import { Logger, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { ClientToServerEvents, JoinAck, ServerToClientEvents, Viewer } from '@kataru/shared';
import { z } from 'zod';
import { SESSION_COOKIE } from '../auth/session-cookie.js';
import { SessionsService } from '../auth/sessions.service.js';
import { CharactersService } from '../characters/characters.service.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from '../universes/universe-context.js';
import { UniversesService } from '../universes/universes.service.js';
import { DirectMessageEvents, type DmMessageSavedEvent } from '../community/direct-messages.service.js';
import { CommunityEvents, type HrpMessageSavedEvent } from '../community/community.service.js';
import { NotificationEvents, type NotificationCreatedEvent } from '../notifications/notifications.service.js';
import { PresenceService } from './presence.service.js';
import { SceneEvents, type PostSavedEvent, type SceneUpdatedEvent } from './scene-events.js';
import { ScenesService } from './scenes.service.js';

/** Ce qu'on garde sur chaque connexion une fois le joueur reconnu. */
type SocketData = { userId: string; viewer: Viewer };
type KataruServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type KataruSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const room = (sceneId: string) => `scene:${sceneId}`;
/** Chaque joueur a sa room : toutes ses connexions (onglets, téléphone) y sont. */
const userRoom = (userId: string) => `user:${userId}`;
const sceneMessage = z.object({ sceneId: z.uuid() });
const typingMessage = z.object({ sceneId: z.uuid(), channel: z.enum(['story', 'ooc']), characterId: z.uuid().nullable() });

/**
 * Concept Nest : un **Gateway** est l'équivalent d'un contrôleur pour les
 * WebSockets. Au lieu de routes HTTP (@Get, @Post), il reçoit des *messages*
 * (@SubscribeMessage('scene:join')) sur une connexion qui reste ouverte.
 *
 * - `@WebSocketGateway()` sans port : Socket.IO se greffe sur le serveur HTTP
 *   de l'API, sur le chemin /socket.io (nginx le relaie déjà en prod).
 * - `@WebSocketServer()` donne le serveur Socket.IO, pour *envoyer* à une
 *   « room » (ici, une room par scène : tous ceux qui la regardent).
 * - `afterInit` / `handleConnection` / `handleDisconnect` (interfaces
 *   OnGatewayInit / OnGatewayConnection / OnGatewayDisconnect) : appelés au
 *   démarrage du gateway, à chaque connexion acceptée et à chaque fermeture.
 * - `@OnEvent(...)` (EventEmitter de Nest) : le gateway écoute les événements
 *   internes émis par PostsService et ScenesService, et les relaie aux navigateurs.
 *
 * Le gateway est injecté comme un service : il reçoit SessionsService,
 * ScenesService… par son constructeur, exactement comme un contrôleur.
 */
@WebSocketGateway()
export class ScenesGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ScenesGateway.name);
  @WebSocketServer() private readonly server!: KataruServer;

  constructor(
    private readonly sessions: SessionsService,
    private readonly users: UsersService,
    private readonly universes: UniversesService,
    private readonly scenes: ScenesService,
    private readonly characters: CharactersService,
    private readonly presence: PresenceService,
  ) {}

  /**
   * Authentification, une fois au démarrage (interface OnGatewayInit) : on pose
   * un *middleware* Socket.IO, qui passe avant que la connexion soit acceptée.
   * Le navigateur envoie le cookie de session avec la requête d'ouverture du
   * WebSocket ; sans session valide, la connexion est refusée.
   * (L'AuthGuard global ne vaut que pour le HTTP : ici, c'est à nous de vérifier.)
   *
   * Pourquoi pas dans handleConnection ? Parce qu'il est appelé *après*
   * l'acceptation : un client rapide pourrait envoyer `scene:join` avant
   * qu'on ait fini de vérifier sa session.
   */
  afterInit(server: KataruServer) {
    server.use((socket, next) => {
      void this.authenticate(socket)
        .then((ok) => next(ok ? undefined : new Error('Connexion requise')))
        .catch((e: unknown) => next(e instanceof Error ? e : new Error('Erreur serveur')));
    });
  }

  private async authenticate(socket: KataruSocket): Promise<boolean> {
    const token = readCookie(socket.handshake.headers.cookie, SESSION_COOKIE);
    const session = token ? await this.sessions.validate(token) : null;
    const user = session ? await this.users.findById(session.userId) : undefined;
    if (!user) return false;
    socket.data = { userId: user.id, viewer: { id: user.id, username: user.username, displayName: user.displayName } };
    return true;
  }

  /** Connexion acceptée (le middleware a déjà reconnu le joueur) : on la range dans sa room perso. */
  async handleConnection(socket: KataruSocket) {
    await socket.join(userRoom(socket.data.userId));
  }

  handleDisconnect(socket: KataruSocket) {
    for (const sceneId of this.presence.scenesOf(socket.id)) this.leave(socket, sceneId);
  }

  /** Je regarde une scène : on vérifie l'accès, puis on m'ajoute à sa room. */
  @SubscribeMessage('scene:join')
  async join(@ConnectedSocket() socket: KataruSocket, @MessageBody() body: unknown): Promise<JoinAck> {
    const parsed = sceneMessage.safeParse(body);
    if (!parsed.success) return { ok: false, error: 'Requête invalide' };
    const { sceneId } = parsed.data;
    try {
      const scene = await this.scenes.findReadable(await this.context(socket.data.userId, sceneId), sceneId);
      await socket.join(room(sceneId));
      this.presence.add(sceneId, socket.id, { viewer: socket.data.viewer, locationId: scene.locationId, open: scene.visibility === 'open' });
      this.broadcastPresence(sceneId);
      return { ok: true };
    } catch (e) {
      if (e instanceof NotFoundException) return { ok: false, error: 'Scène introuvable' };
      this.logger.error(e);
      return { ok: false, error: 'Erreur serveur' };
    }
  }

  @SubscribeMessage('scene:leave')
  onLeave(@ConnectedSocket() socket: KataruSocket, @MessageBody() body: unknown) {
    const parsed = sceneMessage.safeParse(body);
    if (parsed.success) this.leave(socket, parsed.data.sceneId);
  }

  /** « X est en train d'écrire » : relayé aux autres, jamais enregistré. */
  @SubscribeMessage('scene:typing')
  async typing(@ConnectedSocket() socket: KataruSocket, @MessageBody() body: unknown) {
    const parsed = typingMessage.safeParse(body);
    if (!parsed.success || !socket.rooms.has(room(parsed.data.sceneId))) return;
    const { sceneId, channel, characterId } = parsed.data;
    let characterName: string | null = null;
    if (characterId && channel === 'story') {
      const universeId = await this.scenes.universeIdOf(sceneId);
      const brief = universeId && (await this.characters.briefs(universeId, [characterId])).get(characterId);
      // On n'annonce que ses propres persos.
      if (brief && brief.ownerId === socket.data.userId) characterName = brief.name;
    }
    socket.to(room(sceneId)).emit('scene:typing', { sceneId, channel, user: socket.data.viewer, characterName });
  }

  // ── Événements internes → navigateurs ─────────────────────────────────────

  @OnEvent(SceneEvents.postSaved)
  onPostSaved({ post }: PostSavedEvent) {
    this.server.to(room(post.sceneId)).emit('post:upsert', post);
  }

  /** Une notification pour un joueur : poussée à toutes ses connexions. */
  @OnEvent(NotificationEvents.created)
  onNotification({ userId, notification }: NotificationCreatedEvent) {
    this.server.to(userRoom(userId)).emit('notification:new', notification);
  }

  /** Un message HRP : poussé dans la room personnelle de chaque membre de l'univers. */
  @OnEvent(CommunityEvents.messageSaved)
  onHrpMessage({ userIds, message }: HrpMessageSavedEvent) {
    if (userIds.length > 0) this.server.to(userIds.map(userRoom)).emit('hrp:message', message);
  }

  /** Un message privé : poussé aux seuls participants de la conversation. */
  @OnEvent(DirectMessageEvents.saved)
  onDmMessage({ userIds, message }: DmMessageSavedEvent) {
    if (userIds.length > 0) this.server.to(userIds.map(userRoom)).emit('dm:message', message);
  }

  @OnEvent(SceneEvents.updated)
  onSceneUpdated({ sceneId }: SceneUpdatedEvent) {
    this.server.to(room(sceneId)).emit('scene:updated', { sceneId });
  }

  /**
   * Quelqu'un a été retiré d'une scène privée, ou elle vient de passer en
   * privée : on revérifie chaque spectateur et on fait sortir ceux qui n'ont
   * plus le droit de lire (sinon ils continueraient à recevoir les posts).
   */
  @OnEvent(SceneEvents.accessChanged)
  async onAccessChanged({ sceneId }: SceneUpdatedEvent) {
    const sockets = await this.server.in(room(sceneId)).fetchSockets();
    for (const s of sockets) {
      try {
        const scene = await this.scenes.findReadable(await this.context(s.data.userId, sceneId), sceneId);
        this.presence.add(sceneId, s.id, { viewer: s.data.viewer, locationId: scene.locationId, open: scene.visibility === 'open' });
      } catch {
        s.leave(room(sceneId));
        this.presence.remove(sceneId, s.id);
        s.emit('scene:kicked', { sceneId });
      }
    }
    this.broadcastPresence(sceneId);
  }

  // ── Interne ────────────────────────────────────────────────────────────────

  private leave(socket: KataruSocket, sceneId: string) {
    void socket.leave(room(sceneId));
    this.presence.remove(sceneId, socket.id);
    this.broadcastPresence(sceneId);
  }

  private broadcastPresence(sceneId: string) {
    this.server.to(room(sceneId)).emit('scene:presence', { sceneId, viewers: this.presence.viewers(sceneId) });
  }

  /**
   * Le même contexte que l'UniverseGuard construit pour les routes HTTP. Ici
   * pas d'en-tête : l'univers est celui de la scène, et il faut en être membre.
   */
  private async context(userId: string, sceneId: string): Promise<UniverseContext> {
    const universeId = await this.scenes.universeIdOf(sceneId);
    const universe = universeId ? await this.universes.findById(universeId) : undefined;
    const member = universe ? await this.universes.getMember(universe.id, userId) : undefined;
    if (!universe || !member) throw new NotFoundException('Scène introuvable');
    return { universe, member };
  }
}

function readCookie(header: string | undefined, name: string): string | null {
  for (const part of header?.split(';') ?? []) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) {
      try {
        return decodeURIComponent(v.join('='));
      } catch {
        return null;
      }
    }
  }
  return null;
}
