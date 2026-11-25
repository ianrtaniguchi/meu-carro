import React from 'react';
import {
  Cloud,
  CloudOff,
  HardDrive,
  RefreshCw,
} from 'lucide-react';
import { SyncState } from '../../storage/firestoreAdapter';

export const SyncStatusBadge: React.FC<{
  syncState: SyncState;
  onClick?: () => void;
}> = ({ syncState, onClick }) => {
  if (syncState === 'local_only') {
    return (
      <button
        type="button"
        onClick={onClick}
        title="Armazenamento apenas local (IndexedDB)"
        className="inline-flex items-center gap-1 rounded-full border border-gh-border bg-gh-elevated/80 px-2 py-0.5 text-[10px] font-medium text-gh-muted hover:text-gh-text"
      >
        <HardDrive className="h-3 w-3 text-gh-muted" />
        <span>Local</span>
      </button>
    );
  }

  if (syncState === 'syncing') {
    return (
      <span
        title="Sincronizando com o Firestore..."
        className="inline-flex items-center gap-1 rounded-full border border-gh-blue/40 bg-gh-blue/10 px-2 py-0.5 text-[10px] font-medium text-gh-blue"
      >
        <RefreshCw className="h-3 w-3 animate-spin" />
        <span>Sincronizando</span>
      </span>
    );
  }

  if (syncState === 'offline_pending' || syncState === 'error') {
    return (
      <span
        title="Offline ou com alterações pendentes no cache local. Sincronizará ao reconectar."
        className="inline-flex items-center gap-1 rounded-full border border-gh-yellow/40 bg-gh-yellow/10 px-2 py-0.5 text-[10px] font-medium text-gh-yellow"
      >
        <CloudOff className="h-3 w-3" />
        <span>Offline/Pendente</span>
      </span>
    );
  }

  return (
    <span
      title="Sincronizado com o Firebase Firestore"
      className="inline-flex items-center gap-1 rounded-full border border-gh-green/40 bg-gh-green/10 px-2 py-0.5 text-[10px] font-medium text-gh-green"
    >
      <Cloud className="h-3 w-3" />
      <span>Sincronizado</span>
    </span>
  );
};
