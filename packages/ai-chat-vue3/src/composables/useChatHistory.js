import { ref } from 'vue';

const DB_NAME = 'ai-chat-db';
const STORE_NAME = 'messages';
const DB_VERSION = 1;
const EXPIRY_MS = 12 * 60 * 60 * 1000; // 12 Hours

export function useChatHistory() {
  const db = ref(null);

  const openDB = () => {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = (event) => reject('Database error: ' + event.target.errorCode);

      request.onsuccess = (event) => {
        db.value = event.target.result;
        resolve(db.value);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
    });
  };

  const saveMessage = async (message) => {
    if (!db.value) await openDB();
    
    // Create a plain object clone to avoid reactive proxies issues
    // and remove runtime-only states
    const record = {
      id: message.id,
      role: message.role,
      type: message.type,
      content: message.content,
      // Deep clone the audio array to strip Vue Proxies
      audio: message.audio ? [...message.audio] : [], 
      audioDuration: message.audioDuration || 0,
      timestamp: message.timestamp || Date.now(),
      imageUrl: message.imageUrl,
      toolContent: message.toolContent,
      quickReplies: message.quickReplies // Persist quick replies
      // Exclude: isAudioPlaying, isEngineProcessing, playedAudioIndex, etc.
    };

    return new Promise((resolve, reject) => {
      const transaction = db.value.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put(record);

      request.onsuccess = () => resolve();
      request.onerror = (e) => reject(e);
    });
  };

  const loadMessages = async () => {
    if (!db.value) await openDB();

    return new Promise((resolve, reject) => {
      const transaction = db.value.transaction([STORE_NAME], 'readwrite'); // readwrite to delete expired
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = (event) => {
        const now = Date.now();
        const validMessages = [];
        const expiredIds = [];

        event.target.result.forEach(msg => {
          if (now - msg.timestamp > EXPIRY_MS) {
            expiredIds.push(msg.id);
          } else {
            // Hydrate / Sanitize
            validMessages.push({
              ...msg,
              isAudioPlaying: false,
              isEngineProcessing: false,
              playedAudioIndex: 0, // Reset index so user can replay from start manually
              hasAutoplayed: true, // Don't autoplay history
              userInterrupted: false
            });
          }
        });

        // Delete expired
        if (expiredIds.length > 0) {
          expiredIds.forEach(id => store.delete(id));
        }

        // Sort by timestamp if needed, but getAll usually returns in key order if key is id
        // Assuming id is time-based string
        validMessages.sort((a, b) => {
            if (a.id < b.id) return -1;
            if (a.id > b.id) return 1;
            return 0;
        });

        resolve(validMessages);
      };
      
      request.onerror = (e) => reject(e);
    });
  };

  const clearHistory = async () => {
    if (!db.value) await openDB();
    
    return new Promise((resolve, reject) => {
      const transaction = db.value.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.clear();
      
      request.onsuccess = () => resolve();
      request.onerror = (e) => reject(e);
    });
  };

  return {
    saveMessage,
    loadMessages,
    clearHistory
  };
}
