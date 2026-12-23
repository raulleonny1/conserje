export function firebaseErrorMessage(error: unknown): string {
  const code =
    typeof error === "object" && error && "code" in error
      ? String((error as { code: string }).code)
      : "";

  switch (code) {
    case "auth/invalid-email":
      return "El correo no es válido.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Correo o contraseña incorrectos.";
    case "auth/email-already-in-use":
      return "Ese correo ya tiene una cuenta. Inicia sesión.";
    case "auth/weak-password":
      return "La contraseña debe tener al menos 6 caracteres.";
    case "auth/too-many-requests":
      return "Demasiados intentos. Espera un momento y vuelve a probar.";
    case "auth/configuration-not-found":
    case "auth/operation-not-allowed":
      return "Activa Authentication con correo y contraseña en Firebase Console y vuelve a intentarlo.";
    case "auth/invalid-api-key":
    case "auth/api-key-not-valid.-please-pass-a-valid-api-key.":
      return "La clave de Firebase no es válida. Revisa .env.local y reinicia el servidor.";
    case "auth/network-request-failed":
    case "unavailable":
      return "Sin conexión. Revisa la red e inténtalo de nuevo.";
    case "permission-denied":
      return "Firestore ha rechazado el acceso. Publica las reglas de firestore.rules para que solo tú leas tus datos.";
    default:
      return "No se ha podido completar la acción. Inténtalo de nuevo.";
  }
}
