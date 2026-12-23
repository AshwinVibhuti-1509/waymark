/** Thrown by engine functions whose signature is agreed but whose body is not written yet. */
export class NotImplementedError extends Error {
  override readonly name = 'NotImplementedError';
  constructor(feature: string, workPackage: string) {
    super(`${feature} is not implemented yet (planned in ${workPackage}).`);
  }
}
