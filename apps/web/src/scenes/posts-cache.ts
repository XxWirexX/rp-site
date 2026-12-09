import type { Post, PostPage } from '@kataru/shared';
import type { InfiniteData } from '@tanstack/react-query';

/**
 * Remplace ou ajoute un post dans le cache des pages (la page 0 est la plus récente).
 * Sert à la fois à mon propre post (réponse de l'API) et aux posts reçus en direct :
 * si les deux arrivent, le second remplace le premier au lieu de le doubler.
 */
export function upsertPost(data: InfiniteData<PostPage, string | undefined> | undefined, post: Post) {
  if (!data) return data;
  let found = false;
  const pages = data.pages.map((page) => ({
    ...page,
    posts: page.posts.map((p) => {
      if (p.id !== post.id) return p;
      found = true;
      return post;
    }),
  }));
  if (!found && pages[0]) pages[0] = { ...pages[0], posts: [...pages[0].posts, post] };
  return { ...data, pages };
}
