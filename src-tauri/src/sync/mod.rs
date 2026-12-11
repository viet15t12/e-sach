//! Sync extension point (deferred to M6+, see spec section 9).
//!
//! Only the trait interface and status types are declared in v1 so future
//! cloud sync providers (e.g. Google Drive `appDataFolder`) can plug in
//! without changing the app architecture.

use serde::{Deserialize, Serialize};

use crate::error::AppResult;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncStatus {
    pub enabled: bool,
    pub provider: Option<String>,
    pub last_synced_at: Option<i64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncReport {
    pub pulled: usize,
    pub pushed: usize,
}

#[allow(dead_code)]
pub trait SyncProvider: Send + Sync {
    fn pull(&self) -> AppResult<SyncReport>;
    fn push(&self) -> AppResult<SyncReport>;
    fn status(&self) -> AppResult<SyncStatus>;
}

