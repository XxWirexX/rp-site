import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';
import { z } from 'zod';

/**
 * Concept Nest : un **Pipe** transforme ou valide une donnée *avant* qu'elle
 * arrive dans le contrôleur. Ici on valide le corps de la requête avec un
 * schéma Zod de @kataru/shared (le même que le front utilise).
 *
 * Usage : `@Body(new ZodValidationPipe(registerSchema)) body: RegisterInput`
 * Si la validation échoue, Nest renvoie un 400 et le contrôleur n'est jamais appelé.
 */
@Injectable()
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException({
        message: 'Données invalides',
        // { formErrors: [...], fieldErrors: { email: ['Email invalide'] } }
        errors: z.flattenError(result.error),
      });
    }
    return result.data;
  }
}
