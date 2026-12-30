import Pusher from "pusher";
import { env } from "./env.js";

let pusher = null;

export const getPusher = () => {
  if (pusher) {
    return pusher;
  }

  const {
    PUSHER_APP_ID,
    PUSHER_KEY,
    PUSHER_SECRET,
    PUSHER_CLUSTER,
  } = env;

  if (
    !PUSHER_APP_ID ||
    !PUSHER_KEY ||
    !PUSHER_SECRET ||
    !PUSHER_CLUSTER
  ) {
    return null;
  }

  pusher = new Pusher({
    appId: PUSHER_APP_ID,
    key: PUSHER_KEY,
    secret: PUSHER_SECRET,
    cluster: PUSHER_CLUSTER,
    useTLS: true,
  });

  return pusher;
};

export const getChatChannel = (conversationId) => {
  return `private-conversation-${conversationId}`;
};