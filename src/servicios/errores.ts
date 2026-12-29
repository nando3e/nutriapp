/** Error que se le puede enseñar tal cual al usuario (o al agente). */
export class ErrorNegocio extends Error {
  constructor(message: string, readonly estado: 400 | 404 | 409 = 400) {
    super(message);
  }
}
