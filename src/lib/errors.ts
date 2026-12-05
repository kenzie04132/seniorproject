function browserIsOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function errorCode(error: unknown) {
  const code = (error as { code?: unknown })?.code;
  return typeof code === "string" ? code.replace(/^(firestore|auth)\//, "") : "";
}

function isNetworkFailure(error: unknown) {
  const message = String((error as { message?: unknown })?.message ?? "").toLowerCase();
  return error instanceof TypeError && /fetch|network|load failed/.test(message);
}

export function friendlyError(error: unknown, action: string, offline = browserIsOffline()): string {
  const code = errorCode(error);

  if (offline || code === "unavailable" || code === "network-request-failed" || isNetworkFailure(error)) {
    return `You're offline, so we couldn't ${action}. Check your internet and try again.`;
  }
  switch (code) {
    case "permission-denied":
    case "unauthenticated":
      return `You don't have permission to ${action}. Try signing out and back in.`;
    case "not-found":
      return `We couldn't ${action} because it no longer exists. It may have been deleted.`;
    case "deadline-exceeded":
      return `It took too long to ${action}. Please try again.`;
    case "resource-exhausted":
    case "too-many-requests":
      return `Too many requests right now, so we couldn't ${action}. Wait a minute and try again.`;
    default:
      return `Something went wrong, so we couldn't ${action}. Please try again.`;
  }
}
