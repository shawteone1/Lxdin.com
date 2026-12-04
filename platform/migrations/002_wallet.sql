CREATE TABLE portfolio_records (
 id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES organizations(id),
 parent_id TEXT REFERENCES users(id), kind TEXT NOT NULL, version INTEGER NOT NULL,
 data_json TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, FOREIGN KEY(parent_id,tenant_id) REFERENCES users(id,tenant_id)
);
CREATE INDEX portfolio_owner ON portfolio_records(tenant_id,parent_id,kind);
CREATE TABLE portfolio_versions (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, record_id TEXT NOT NULL REFERENCES portfolio_records(id),
 version INTEGER NOT NULL, data_json TEXT NOT NULL, actor_id TEXT NOT NULL REFERENCES users(id), at INTEGER NOT NULL,
 UNIQUE(record_id,version)
);
CREATE TRIGGER portfolio_no_update BEFORE UPDATE ON portfolio_versions BEGIN SELECT RAISE(ABORT,'append only'); END;
CREATE TRIGGER portfolio_no_delete BEFORE DELETE ON portfolio_versions BEGIN SELECT RAISE(ABORT,'append only'); END;
