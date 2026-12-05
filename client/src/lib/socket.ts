import { io, type Socket } from 'socket.io-client';
import { API_BASE_URL, getStoredToken } from './api';

let socketInstance: Socket | null = null;
let currentToken: string | null = null;

export function connectSocket(token?: string): Socket {
  const authToken = token || getStoredToken();
  if (!authToken) {
    throw new Error('Cannot connect socket without authentication token');
  }

  if (socketInstance && currentToken === authToken) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.disconnect();
  }

  currentToken = authToken;
  socketInstance = io(API_BASE_URL || undefined, {
    auth: { token: authToken },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  return socketInstance;
}

export function getSocket(): Socket | null {
  return socketInstance;
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
    currentToken = null;
  }
}
