import { openDB, type IDBPDatabase } from 'idb';
import type {
  AuditLogEntry,
  StudioBackupPayload,
  StudioEntity,
  StudioGroup,
  StudioLayout,
  StudioRelationship,
  StudioScenario,
} from '../types';

const DB_NAME = 'ers-local-db';
const DB_VERSION = 1;

interface ErsDB {
  groups: { key: string; value: StudioGroup };
  scenarios: { key: string; value: StudioScenario; indexes: { groupId: string } };
  entities: { key: string; value: StudioEntity; indexes: { scenarioId: string; groupId: string } };
  relationships: {
    key: string;
    value: StudioRelationship;
    indexes: { scenarioId: string; groupId: string };
  };
  layouts: { key: string; value: StudioLayout };
  auditLog: { key: string; value: AuditLogEntry; indexes: { groupId: string } };
}

let dbPromise: Promise<IDBPDatabase<ErsDB>> | null = null;

function getDb(): Promise<IDBPDatabase<ErsDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ErsDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('groups')) {
          db.createObjectStore('groups', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('scenarios')) {
          const s = db.createObjectStore('scenarios', { keyPath: 'id' });
          s.createIndex('groupId', 'groupId');
        }
        if (!db.objectStoreNames.contains('entities')) {
          const e = db.createObjectStore('entities', { keyPath: 'id' });
          e.createIndex('scenarioId', 'scenarioId');
          e.createIndex('groupId', 'groupId');
        }
        if (!db.objectStoreNames.contains('relationships')) {
          const r = db.createObjectStore('relationships', { keyPath: 'id' });
          r.createIndex('scenarioId', 'scenarioId');
          r.createIndex('groupId', 'groupId');
        }
        if (!db.objectStoreNames.contains('layouts')) {
          db.createObjectStore('layouts', { keyPath: 'scenarioId' });
        }
        if (!db.objectStoreNames.contains('auditLog')) {
          const a = db.createObjectStore('auditLog', { keyPath: 'id' });
          a.createIndex('groupId', 'groupId');
        }
      },
    });
  }
  return dbPromise;
}

export const studioDb = {
  async loadAll(): Promise<Omit<StudioBackupPayload, 'schemaVersion' | 'appVersion' | 'exportedAt'>> {
    const db = await getDb();
    const [groups, scenarios, entities, relationships, layouts, auditLog] = await Promise.all([
      db.getAll('groups'),
      db.getAll('scenarios'),
      db.getAll('entities'),
      db.getAll('relationships'),
      db.getAll('layouts'),
      db.getAll('auditLog'),
    ]);
    return { groups, scenarios, entities, relationships, layouts, auditLog };
  },

  async saveGroup(group: StudioGroup): Promise<void> {
    const db = await getDb();
    await db.put('groups', group);
  },

  async saveScenario(scenario: StudioScenario): Promise<void> {
    const db = await getDb();
    await db.put('scenarios', scenario);
  },

  async saveEntity(entity: StudioEntity): Promise<void> {
    const db = await getDb();
    await db.put('entities', entity);
  },

  async deleteEntity(entityId: string): Promise<void> {
    const db = await getDb();
    await db.delete('entities', entityId);
  },

  async saveRelationship(rel: StudioRelationship): Promise<void> {
    const db = await getDb();
    await db.put('relationships', rel);
  },

  async deleteRelationship(relId: string): Promise<void> {
    const db = await getDb();
    await db.delete('relationships', relId);
  },

  async saveLayout(layout: StudioLayout): Promise<void> {
    const db = await getDb();
    await db.put('layouts', layout);
  },

  async appendAudit(entry: AuditLogEntry): Promise<void> {
    const db = await getDb();
    await db.put('auditLog', entry);
  },

  async clearAll(): Promise<void> {
    const db = await getDb();
    const tx = db.transaction(
      ['groups', 'scenarios', 'entities', 'relationships', 'layouts', 'auditLog'],
      'readwrite'
    );
    await Promise.all([
      tx.objectStore('groups').clear(),
      tx.objectStore('scenarios').clear(),
      tx.objectStore('entities').clear(),
      tx.objectStore('relationships').clear(),
      tx.objectStore('layouts').clear(),
      tx.objectStore('auditLog').clear(),
      tx.done,
    ]);
  },

  async exportBackup(): Promise<StudioBackupPayload> {
    const data = await this.loadAll();
    return {
      schemaVersion: 1,
      appVersion: '0.1.0',
      exportedAt: new Date().toISOString(),
      ...data,
    };
  },

  async restoreBackup(payload: StudioBackupPayload): Promise<void> {
    if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.groups)) {
      throw new Error('Invalid backup payload: missing schemaVersion 1 or groups array.');
    }
    const db = await getDb();
    const tx = db.transaction(
      ['groups', 'scenarios', 'entities', 'relationships', 'layouts', 'auditLog'],
      'readwrite'
    );
    await Promise.all([
      tx.objectStore('groups').clear(),
      tx.objectStore('scenarios').clear(),
      tx.objectStore('entities').clear(),
      tx.objectStore('relationships').clear(),
      tx.objectStore('layouts').clear(),
      tx.objectStore('auditLog').clear(),
    ]);
    for (const g of payload.groups ?? []) await tx.objectStore('groups').put(g);
    for (const s of payload.scenarios ?? []) await tx.objectStore('scenarios').put(s);
    for (const e of payload.entities ?? []) await tx.objectStore('entities').put(e);
    for (const r of payload.relationships ?? []) await tx.objectStore('relationships').put(r);
    for (const l of payload.layouts ?? []) await tx.objectStore('layouts').put(l);
    for (const a of payload.auditLog ?? []) await tx.objectStore('auditLog').put(a);
    await tx.done;
  },

  async loadBundle(bundle: {
    group: StudioGroup;
    scenario: StudioScenario;
    entities: StudioEntity[];
    relationships: StudioRelationship[];
    layout?: StudioLayout;
  }): Promise<void> {
    const db = await getDb();
    const tx = db.transaction(
      ['groups', 'scenarios', 'entities', 'relationships', 'layouts'],
      'readwrite'
    );
    await tx.objectStore('groups').put(bundle.group);
    await tx.objectStore('scenarios').put(bundle.scenario);
    for (const e of bundle.entities) await tx.objectStore('entities').put(e);
    for (const r of bundle.relationships) await tx.objectStore('relationships').put(r);
    if (bundle.layout) await tx.objectStore('layouts').put(bundle.layout);
    await tx.done;
  },
};
