import mongoose from 'mongoose';

let lastDbError: string | null = null;
let connectionPromise: Promise<boolean> | null = null;

export function isMongoConfigured(): boolean {
  const uri = process.env.MONGODB_URI?.trim();
  return Boolean(
    uri &&
      uri.length > 0 &&
      !uri.includes('<username>') &&
      !uri.includes('MY_MONGODB_URI')
  );
}

export async function connectToDatabase(): Promise<boolean> {
  if (!isMongoConfigured()) {
    lastDbError =
      'MONGODB_URI is not configured in server environment variables.';
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    lastDbError = null;
    return true;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  const uri = process.env.MONGODB_URI!.trim();

  connectionPromise = mongoose
    .connect(uri, {
      serverSelectionTimeoutMS: 6000,
      socketTimeoutMS: 20000,
      maxPoolSize: 10,
    })
    .then(() => {
      lastDbError = null;
      return true;
    })
    .catch((err: unknown) => {
      const message =
        err instanceof Error ? err.message : 'Unable to connect to MongoDB Atlas.';
      lastDbError = message;
      return false;
    })
    .finally(() => {
      connectionPromise = null;
    });

  return connectionPromise;
}

export function getDbStatus() {
  const configured = isMongoConfigured();
  const connected = mongoose.connection.readyState === 1;

  let statusLabel = 'Not Configured';
  if (configured && connected) {
    statusLabel = 'Connected';
  } else if (configured && mongoose.connection.readyState === 2) {
    statusLabel = 'Connecting';
  } else if (configured) {
    statusLabel = 'Connection Failed';
  }

  return {
    configured,
    connected,
    statusLabel,
    error: connected ? null : lastDbError,
  };
}
