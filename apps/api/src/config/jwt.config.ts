/**
 * Devuelve el secreto usado para firmar y verificar los JWT.
 *
 * Nunca se debe usar un valor por defecto en código: un secreto conocido
 * permitiría a un atacante forjar tokens válidos y suplantar a cualquier
 * usuario. Por eso exigimos que `JWT_SECRET` esté definido y sea
 * suficientemente largo.
 */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.trim().length < 16) {
    throw new Error(
      'JWT_SECRET no está configurado o es demasiado corto. ' +
        'Defina una variable de entorno JWT_SECRET con al menos 16 caracteres aleatorios.',
    );
  }

  return secret;
}
