# Light Lab transactional history foundation

The dedicated IndexedDB store is local to the current browser origin. It accepts
validated legacy PPFD/ePAR readings, inserts each record in an atomic transaction,
rejects conflicting duplicate IDs, separates measurement bases, and returns a
bounded chronological selection without silently deleting older records.

Legacy migration writes the completion marker and imported records atomically.
It never removes or rewrites the original local-storage array. Invalid rows are
counted, not silently converted to zero. A conflicting ID aborts the migration.
The completion marker prevents deleted records from reappearing through a second
import.

This module is a foundation, not an active replacement for the page logger.
Before switching the existing UI, connect all save, clear, export, chart, backup,
restore and automatic logging paths to the same async store, preserve the legacy
key for recovery, handle multi-tab upgrades and storage failures visibly, and
verify parity of historical measurements and their provenance. Do not run
migration against an unreadable or unknown legacy snapshot. Browser storage is
not permanent backup and may be cleared by the browser or user.

API patterns were informed by the IndexedDB transaction and upgrade approach
documented in jakearchibald/idb (ISC; inspected revision
654c746bef13f9fe7f5871e03ac58015cebace5a). The implementation uses native browser
APIs and contains no copied upstream code or new runtime dependencies.

Tests: 26 actual IndexedDB browser checks are wired into the existing PPFD
browser acceptance runner. The exact source and test file hashes were reproduced
locally; 13 Node validation checks passed. Local browser navigation was blocked
by the execution environment, so actual IndexedDB transaction results require CI.
