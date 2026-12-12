<?php
/**
 * Plugin Name: DTF Pedigree Studio Private Storage
 * Description: Owner-scoped, revision-checked private project storage for Pedigree Studio.
 * Version: 0.2.0
 * Requires PHP: 8.0
 */
if (!defined('ABSPATH')) { exit; }

const DTF_PEDIGREE_NS = 'dtf-pedigree/v1';
const DTF_PEDIGREE_MAX_BYTES = 8388608;
const DTF_PEDIGREE_DB_SCHEMA = 2;
const DTF_PEDIGREE_SCHEMA_OPTION = 'dtf_pedigree_db_schema';

function dtf_pedigree_table(): string {
    global $wpdb;
    return $wpdb->prefix . 'dtf_pedigree_projects';
}
function dtf_pedigree_schema_ready(): bool {
    return (string)get_option(DTF_PEDIGREE_SCHEMA_OPTION, '') === (string)DTF_PEDIGREE_DB_SCHEMA;
}
function dtf_pedigree_verify_schema(): bool {
    global $wpdb;
    $table = dtf_pedigree_table();
    $columns = $wpdb->get_results("SHOW COLUMNS FROM `$table`", ARRAY_A);
    if (!is_array($columns) || $wpdb->last_error !== '') { return false; }
    $by_name = array_column($columns, null, 'Field');
    $expected = ['owner_id'=>'bigint','revision'=>'bigint','payload'=>'longtext','payload_hash'=>'char(64)','previous_payload'=>'longtext','previous_revision'=>'bigint','previous_hash'=>'char(64)','updated_at'=>'datetime'];
    foreach ($expected as $name => $type) {
        if (!isset($by_name[$name]) || strpos(strtolower($by_name[$name]['Type']), $type) !== 0) { return false; }
    }
    $indexes = $wpdb->get_results("SHOW INDEX FROM `$table` WHERE Key_name = 'PRIMARY'", ARRAY_A);
    return is_array($indexes) && $wpdb->last_error === '' && count($indexes) === 1
        && $indexes[0]['Column_name'] === 'owner_id' && (int)$indexes[0]['Non_unique'] === 0;
}
function dtf_pedigree_install(): void {
    // Never downgrade an installation created by a newer plugin version.
    if ((int)get_option(DTF_PEDIGREE_SCHEMA_OPTION, 0) > DTF_PEDIGREE_DB_SCHEMA) {
        wp_die('A newer pedigree database schema exists. Restore the matching plugin version.');
    }
    global $wpdb;
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    $table = dtf_pedigree_table();
    $charset = $wpdb->get_charset_collate();
    dbDelta("CREATE TABLE $table (
        owner_id bigint(20) unsigned NOT NULL,
        revision bigint(20) unsigned NOT NULL,
        payload longtext NOT NULL,
        payload_hash char(64) NOT NULL,
        previous_payload longtext NULL,
        previous_revision bigint(20) unsigned NULL,
        previous_hash char(64) NULL,
        updated_at datetime NOT NULL,
        PRIMARY KEY  (owner_id)
    ) $charset;");
    if (!dtf_pedigree_verify_schema()) { wp_die('Pedigree database schema could not be verified. No schema version was advanced.'); }
    update_option(DTF_PEDIGREE_SCHEMA_OPTION, DTF_PEDIGREE_DB_SCHEMA, false);
    if (!dtf_pedigree_schema_ready()) { wp_die('Pedigree schema version could not be saved.'); }
}
register_activation_hook(__FILE__, 'dtf_pedigree_install');

function dtf_pedigree_error(string $code, string $message, int $status, array $data = []): WP_Error {
    return new WP_Error('dtf_pedigree_' . $code, $message, ['status' => $status] + $data);
}
function dtf_pedigree_permission() {
    if (!is_user_logged_in()) {
        return dtf_pedigree_error('auth_required', 'Sign in to access a private pedigree project.', 401);
    }
    // Version 0.1 deliberately grants access only to site administrators, each to
    // their own account. WordPress REST cookie authentication requires a nonce.
    if (!current_user_can('manage_options')) {
        return dtf_pedigree_error('forbidden', 'This account does not have pedigree storage access.', 403);
    }
    return dtf_pedigree_schema_ready() ? true
        : dtf_pedigree_error('schema_required', 'Private storage requires a verified database upgrade. Open the WordPress Tools page.', 503);
}
function dtf_pedigree_name($value): bool {
    return is_string($value) && $value !== '' && strlen($value) <= 400
        && $value === trim($value) && !in_array($value, ['__proto__','constructor','prototype','(Blank)'], true)
        && !preg_match('/[\x00-\x1f\x7f]/', $value);
}
function dtf_pedigree_validate($project): bool {
    if (!is_object($project) || ($project->format ?? null) !== 'dtf-pedigree-project'
        || ($project->schema ?? null) !== 1 || !is_object($project->records ?? null)
        || !is_object($project->settings ?? null) || !is_object($project->reviews ?? null)
        || !is_object($project->archivedReviews ?? null)) { return false; }
    $records = get_object_vars($project->records);
    if (!$records || count($records) > 10000) { return false; }
    $ids = []; $remaining = []; $children = []; $cultivars = [];
    foreach ($records as $name => $r) {
        $name = (string)$name;
        if (!dtf_pedigree_name($name) || !is_object($r)
            || !is_array($r->parents ?? null) || count($r->parents) !== 2
            || !is_bool($r->roles ?? null) || !is_bool($r->cultivar ?? null)
            || !is_string($r->note ?? null)
            || !in_array($r->status ?? null, ['confirmed','supported','reported','unknown'], true)) { return false; }
        $id = $r->identityId ?? null;
        if (!is_string($id) || !preg_match('/^[A-Za-z0-9_-]{1,128}$/D', $id)
            || in_array($id, ['__proto__','constructor','prototype'], true) || isset($ids[$id])) { return false; }
        $ids[$id] = true;
        if ($r->cultivar) { $cultivars[$name] = true; }
        $parents = [];
        foreach ($r->parents as $p) {
            if (!is_string($p) || ($p !== '' && (!dtf_pedigree_name($p) || !array_key_exists($p, $records)))) { return false; }
            if ($p === '') { if ($r->roles) { return false; } continue; }
            $parents[$p] = true;
        }
        $remaining[$name] = count($parents);
        foreach ($parents as $p => $_) { $children[$p][] = $name; }
    }
    $ready = [];
    foreach ($remaining as $name => $count) { if ($count === 0) { $ready[] = $name; } }
    for ($i = 0; $i < count($ready); $i++) {
        foreach ($children[$ready[$i]] ?? [] as $child) {
            if (--$remaining[$child] === 0) { $ready[] = $child; }
        }
    }
    if (count($ready) !== count($records) || !$cultivars) { return false; }
    $s = $project->settings;
    if (!is_string($s->cultivar ?? null) || !isset($cultivars[$s->cultivar])
        || !is_string($s->record ?? null) || !isset($records[$s->record])
        || !in_array($s->mode ?? null, ['single','four'], true)
        || !is_array($s->sheet ?? null) || count($s->sheet) !== 4) { return false; }
    foreach ($s->sheet as $name) {
        if (!is_string($name) || ($name !== '(Blank)' && !isset($cultivars[$name]))) { return false; }
    }
    foreach (['reported','sourceOnly','leaves','scallops','strict','requireReview'] as $flag) {
        if (!is_bool($s->$flag ?? null)) { return false; }
    }
    // Approval/evidence payloads are private client records, not server-issued certification.
    return true;
}
function dtf_pedigree_canonical($value) {
    if (is_object($value)) {
        $props = get_object_vars($value); ksort($props, SORT_STRING);
        $out = new stdClass();
        foreach ($props as $key => $child) { $out->{$key} = dtf_pedigree_canonical($child); }
        return $out;
    }
    if (is_array($value)) { return array_map('dtf_pedigree_canonical', $value); }
    return $value;
}
function dtf_pedigree_hash(object $project): string {
    $copy = clone $project;
    unset($copy->exportedAt);
    return hash('sha256', json_encode(dtf_pedigree_canonical($copy), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
}
function dtf_pedigree_response(array $payload, int $status = 200): WP_REST_Response {
    $response = new WP_REST_Response($payload, $status);
    $response->header('Cache-Control', 'private, no-store, max-age=0');
    $response->header('Vary', 'Cookie, Authorization');
    return $response;
}
function dtf_pedigree_read_row(int $owner) {
    global $wpdb;
    $table = dtf_pedigree_table();
    $row = $wpdb->get_row($wpdb->prepare("SELECT revision, payload, payload_hash, previous_payload, previous_revision, previous_hash, updated_at FROM $table WHERE owner_id = %d", $owner), ARRAY_A);
    if ($wpdb->last_error !== '') { return dtf_pedigree_error('storage_unavailable', 'Private storage is unavailable.', 503); }
    return $row;
}
function dtf_pedigree_verified_payload(array $row) {
    $project = json_decode($row['payload'] ?? '');
    if (!dtf_pedigree_validate($project) || !is_string($row['payload_hash'] ?? null)
        || !hash_equals($row['payload_hash'], dtf_pedigree_hash($project))) {
        return dtf_pedigree_error('invalid_storage', 'Stored project failed its integrity check. Recover from a backup or previous revision.', 503);
    }
    return $project;
}
function dtf_pedigree_get(WP_REST_Request $request) {
    $row = dtf_pedigree_read_row(get_current_user_id());
    if (is_wp_error($row)) { return $row; }
    if (!$row) { return dtf_pedigree_response(['revision' => 0, 'project' => null, 'hasPrevious' => false]); }
    $project = dtf_pedigree_verified_payload($row);
    if (is_wp_error($project)) {
        return dtf_pedigree_error('invalid_storage', 'Stored project failed its integrity check. Recover the previous revision or restore an offline backup.', 503, ['currentRevision' => (int)$row['revision'], 'hasPrevious' => $row['previous_payload'] !== null]);
    }
    return dtf_pedigree_response(['revision' => (int)$row['revision'], 'project' => $project, 'hasPrevious' => $row['previous_payload'] !== null, 'updatedAt' => $row['updated_at']]);
}
function dtf_pedigree_previous(WP_REST_Request $request) {
    $row = dtf_pedigree_read_row(get_current_user_id());
    if (is_wp_error($row)) { return $row; }
    if (!$row || $row['previous_payload'] === null) { return dtf_pedigree_error('no_previous', 'No previous revision is available.', 404); }
    $project = json_decode($row['previous_payload']);
    if (!dtf_pedigree_validate($project) || ($row['previous_hash'] !== null && !hash_equals($row['previous_hash'], dtf_pedigree_hash($project)))) {
        return dtf_pedigree_error('invalid_storage', 'Previous project failed validation. Use an offline backup.', 503);
    }
    // Pre-upgrade snapshots have no stored hash. Do not claim that they were verified.
    return dtf_pedigree_response(['revision' => (int)($row['previous_revision'] ?? ((int)$row['revision'] - 1)), 'currentRevision' => (int)$row['revision'], 'project' => $project, 'integrityVerified' => $row['previous_hash'] !== null]);
}
function dtf_pedigree_put(WP_REST_Request $request) {
    global $wpdb;
    $raw = $request->get_body();
    if (strlen($raw) > DTF_PEDIGREE_MAX_BYTES) { return dtf_pedigree_error('too_large', 'Project exceeds the 8 MiB storage limit.', 413); }
    $input = json_decode($raw, false, 64);
    if (!is_object($input) || !is_int($input->expectedRevision ?? null) || $input->expectedRevision < 0
        || !dtf_pedigree_validate($input->project ?? null)) { return dtf_pedigree_error('invalid_project', 'Invalid revision or project payload.', 400); }
    $owner = get_current_user_id(); // Never accept an owner ID from the request.
    $revision = $input->expectedRevision;
    $project = $input->project;
    $payload = json_encode($project, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (!is_string($payload)) { return dtf_pedigree_error('invalid_project', 'Cannot encode project.', 400); }
    $hash = dtf_pedigree_hash($project);
    $row = dtf_pedigree_read_row($owner);
    if (is_wp_error($row)) { return $row; }
    $current = $row ? (int)$row['revision'] : 0;
    if ($revision !== $current) { return dtf_pedigree_error('revision_conflict', 'Another save changed this project. Reload or export a backup before resolving.', 409, ['currentRevision' => $current]); }
    if ($row) {
        $verified = dtf_pedigree_verified_payload($row);
        // A deliberate recovery may replace damaged current data, but never
        // acknowledge an unchanged save when its actual stored bytes are invalid.
        if (is_wp_error($verified) && hash_equals((string)$row['payload_hash'], $hash)) {
            return $verified;
        }
    }
    if ($row && hash_equals($row['payload_hash'], $hash)) {
        return dtf_pedigree_response(['revision' => $current, 'changed' => false]);
    }
    $table = dtf_pedigree_table(); $now = gmdate('Y-m-d H:i:s');
    // One atomic SQL statement per save. Preserve the old payload before changing it.
    if (!$row) {
        $previous_suppression = $wpdb->suppress_errors(true);
        $changed = $wpdb->query($wpdb->prepare("INSERT INTO $table (owner_id, revision, payload, payload_hash, updated_at) VALUES (%d, 1, %s, %s, %s) ", $owner, $payload, $hash, $now));
        $wpdb->suppress_errors($previous_suppression);
    } else {
        // On recovery, preserve the last known valid backup rather than copying
        // the corrupt current payload into the recovery slot.
        $backup_assignment = is_wp_error($verified) ? 'previous_revision = COALESCE(previous_revision, revision - 1), ' : 'previous_payload = payload, previous_revision = revision, previous_hash = payload_hash, ';
        $changed = $wpdb->query($wpdb->prepare("UPDATE $table SET ${backup_assignment}payload = %s, payload_hash = %s, revision = revision + 1, updated_at = %s WHERE owner_id = %d AND revision = %d", $payload, $hash, $now, $owner, $revision));
    }
    if ($changed === false) {
        // A competing first insert may win the unique owner key. Distinguish
        // this from a database failure without exposing database diagnostics.
        $latest = dtf_pedigree_read_row($owner);
        if (!$row && !is_wp_error($latest) && $latest) {
            return dtf_pedigree_error('revision_conflict', 'Concurrent first save detected; no overwrite was made.', 409, ['currentRevision' => (int)$latest['revision']]);
        }
        return dtf_pedigree_error('storage_unavailable', 'Project was not saved.', 503);
    }
    if ($changed !== 1) {
        $latest = dtf_pedigree_read_row($owner);
        if (is_wp_error($latest)) { return $latest; }
        return dtf_pedigree_error('revision_conflict', 'Concurrent save detected; no overwrite was made.', 409, ['currentRevision' => $latest ? (int)$latest['revision'] : 0]);
    }
    // Re-read the durable row before reporting success. A later writer may
    // have advanced it already; never tell the client to reuse a stale revision.
    $saved = dtf_pedigree_read_row($owner);
    if (is_wp_error($saved) || !$saved) {
        return dtf_pedigree_error('save_unverified', 'Save outcome could not be verified. Reload the account before retrying.', 503);
    }
    if ((int)$saved['revision'] !== $revision + 1) {
        return dtf_pedigree_error('revision_conflict', 'The project changed after the save. Reload before editing.', 409, ['currentRevision' => (int)$saved['revision']]);
    }
    if (!hash_equals($hash, (string)$saved['payload_hash']) || $saved['payload'] !== $payload || is_wp_error(dtf_pedigree_verified_payload($saved))) {
        return dtf_pedigree_error('save_unverified', 'Stored content does not match the submitted project. Keep your local backup and reload.', 503);
    }
    return dtf_pedigree_response(['revision' => $revision + 1, 'changed' => true, 'verified' => true, 'hasPrevious' => $saved['previous_payload'] !== null]);
}
add_action('rest_api_init', function () {
    register_rest_route(DTF_PEDIGREE_NS, '/project', [
        ['methods' => 'GET', 'callback' => 'dtf_pedigree_get', 'permission_callback' => 'dtf_pedigree_permission'],
        ['methods' => 'PUT', 'callback' => 'dtf_pedigree_put', 'permission_callback' => 'dtf_pedigree_permission'],
    ]);
    register_rest_route(DTF_PEDIGREE_NS, '/project/previous', [
        'methods' => 'GET', 'callback' => 'dtf_pedigree_previous', 'permission_callback' => 'dtf_pedigree_permission',
    ]);
});
add_filter('rest_post_dispatch', function ($response, $server, $request) {
    if (strpos($request->get_route(), '/' . DTF_PEDIGREE_NS . '/') === 0) {
        $response->header('Cache-Control', 'private, no-store, max-age=0');
        $response->header('Vary', 'Cookie, Authorization');
    }
    return $response;
}, 10, 3);

// The production ZIP will include studio.html copied from the canonical source.
// Never expose a nonce in the public standalone page or in URL parameters.
add_action('admin_menu', function () {
    add_management_page('DTF Pedigree Studio', 'DTF Pedigree Studio', 'manage_options', 'dtf-pedigree-studio', function () {
        if (!current_user_can('manage_options')) { wp_die('Access denied.', '', ['response' => 403]); }
        echo '<div class="wrap"><h1>DTF Pedigree Studio</h1>';
        if (!dtf_pedigree_schema_ready()) {
            echo '<p>Private database needs installation or upgrade. Back up before continuing.</p><form method="post" action="' . esc_url(admin_url('admin-post.php')) . '"><input type="hidden" name="action" value="dtf_pedigree_upgrade">';
            wp_nonce_field('dtf_pedigree_upgrade');
            submit_button('Verify and upgrade database');
            echo '</form>';
        } else {
            echo '<p><a class="button button-primary" href="' . esc_url(admin_url('admin-post.php?action=dtf_pedigree_studio')) . '">Open private Studio</a></p>';
        }
        echo '</div>';
    });
});
add_action('admin_post_dtf_pedigree_upgrade', function () {
    if (!current_user_can('manage_options')) { wp_die('Access denied.', '', ['response' => 403]); }
    check_admin_referer('dtf_pedigree_upgrade');
    dtf_pedigree_install();
    wp_safe_redirect(admin_url('tools.php?page=dtf-pedigree-studio'));
    exit;
});
add_action('admin_post_dtf_pedigree_studio', function () {
    if (!is_user_logged_in() || !current_user_can('manage_options')) { wp_die('Access denied.', '', ['response' => 403]); }
    $path = __DIR__ . '/studio.html';
    if (!is_readable($path)) { wp_die('The qualified Studio application bundle is missing.', '', ['response' => 503]); }
    $html = file_get_contents($path);
    if (!is_string($html) || substr_count($html, '<script>') !== 1) { wp_die('Invalid Studio bundle.', '', ['response' => 503]); }
    $config = wp_json_encode(['endpoint' => rest_url(DTF_PEDIGREE_NS . '/project'), 'nonce' => wp_create_nonce('wp_rest'), 'ownerId' => get_current_user_id()], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
    nocache_headers();
    header('Content-Type: text/html; charset=UTF-8');
    header('Cache-Control: private, no-store, max-age=0');
    header('X-Frame-Options: SAMEORIGIN');
    echo str_replace('<script>', '<script type="application/json" id="dtf-private-config">' . $config . '</script><script>', $html);
    exit;
});
