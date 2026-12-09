import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { createPostSchema, updatePostSchema, type Post as PostDto, type PostPage, type PostRevision } from '@kataru/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { Universe, type UniverseContext } from '../universes/universe-context.js';
import { UniverseGuard } from '../universes/universe.guard.js';
import { PostsService } from './posts.service.js';

export type CreatePostBody = z.output<typeof createPostSchema>;

const pageQuery = z.object({
  channel: z.enum(['story', 'ooc']).default('story'),
  before: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

/**
 * Concept Nest : le chemin du contrôleur peut contenir un paramètre.
 * `scenes/:sceneId/posts` + `@Param('sceneId')` donne des routes imbriquées
 * (/api/scenes/123/posts) sans répéter le préfixe sur chaque méthode.
 */
@Controller('scenes/:sceneId/posts')
@UseGuards(UniverseGuard)
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  /** GET : ?channel=story (le récit) ou ooc (les coulisses), ?before=<postId> pour remonter. */
  @Get()
  page(
    @Universe() ctx: UniverseContext,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
    @Query(new ZodValidationPipe(pageQuery)) q: z.output<typeof pageQuery>,
  ): Promise<PostPage> {
    return this.posts.page(ctx, sceneId, q.channel, q.before, q.limit);
  }

  /** POST : écrire en tant que perso (ic), en HRP (ooc), ou lancer les dés (roll). */
  @Post()
  create(
    @Universe() ctx: UniverseContext,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
    @Body(new ZodValidationPipe(createPostSchema)) body: CreatePostBody,
  ): Promise<PostDto> {
    return this.posts.create(ctx, sceneId, body);
  }

  @Patch(':postId')
  update(
    @Universe() ctx: UniverseContext,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
    @Param('postId', ParseUUIDPipe) postId: string,
    @Body(new ZodValidationPipe(updatePostSchema)) body: z.infer<typeof updatePostSchema>,
  ): Promise<PostDto> {
    return this.posts.update(ctx, sceneId, postId, body.body);
  }

  @Delete(':postId')
  remove(
    @Universe() ctx: UniverseContext,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
    @Param('postId', ParseUUIDPipe) postId: string,
  ): Promise<PostDto> {
    return this.posts.remove(ctx, sceneId, postId);
  }

  @Get(':postId/revisions')
  revisions(
    @Universe() ctx: UniverseContext,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
    @Param('postId', ParseUUIDPipe) postId: string,
  ): Promise<PostRevision[]> {
    return this.posts.revisions(ctx, sceneId, postId);
  }
}
