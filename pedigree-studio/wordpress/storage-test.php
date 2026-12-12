<?php
// Test the actual plugin callbacks against a deterministic wpdb double. A real
// WordPress/MySQL staging acceptance run is still required before installation.
define('ABSPATH', __DIR__ . '/');
define('ARRAY_A', 'ARRAY_A');
class WP_Error {
    public function __construct(public $code, public $message, public $data) {}
}
class WP_REST_Response {
    public $headers = [];
    public function __construct(public $data, public $status = 200) {}
    public function header($key, $value) { $this->headers[$key] = $value; }
}
class WP_REST_Request {
    public function __construct(private $body = '') {}
    public function get_body() { return $this->body; }
}
function register_activation_hook(...$args) {}
function add_action(...$args) {}
function add_filter(...$args) {}
function is_user_logged_in() { return $GLOBALS['owner'] > 0; }
function current_user_can($cap) { return $cap === 'manage_options' && $GLOBALS['admin']; }
function get_current_user_id() { return $GLOBALS['owner']; }
function is_wp_error($value) { return $value instanceof WP_Error; }
function get_option($name,$default=false) { return $GLOBALS['options'][$name] ?? $default; }
$GLOBALS['options']=[];
class TestDB {
    public $prefix = 'wp_';
    public $last_error = '';
    public $rows = [];
    public $writes = 0;
    public $fail = false;
    public $race = false;
    public $suppression = false;
    public $corrupt_after_write = false;
    public $schema_ok = true;
    public function get_results($sql,$mode) {
        $this->last_error='';
        if (strpos($sql,'SHOW INDEX')===0) return [['Column_name'=>$this->schema_ok?'owner_id':'revision','Non_unique'=>0]];
        return array_map(fn($name,$type)=>['Field'=>$name,'Type'=>$type], ['owner_id','revision','payload','payload_hash','previous_payload','previous_revision','previous_hash','updated_at'], ['bigint(20) unsigned','bigint(20) unsigned','longtext','char(64)','longtext','bigint(20) unsigned','char(64)','datetime']);
    }
    public function prepare($sql, ...$args) { return [$sql, $args]; }
    public function suppress_errors($value) { $prior = $this->suppression; $this->suppression = $value; return $prior; }
    public function get_row($query, $mode) { $this->last_error = ''; return $this->rows[$query[1][0]] ?? null; }
    public function query($query) {
        [$sql, $args] = $query; $this->writes++;
        if ($this->fail) { $this->last_error = 'database failure'; return false; }
        if (strpos($sql, 'INSERT INTO') === 0) {
            [$owner,$payload,$hash,$now] = $args;
            if (isset($this->rows[$owner])) { $this->last_error = 'duplicate key'; return false; }
            $this->rows[$owner] = ['revision'=>1,'payload'=>$payload,'payload_hash'=>$hash,'previous_payload'=>null,'previous_revision'=>null,'previous_hash'=>null,'updated_at'=>$now];
            return 1;
        }
        [$payload,$hash,$now,$owner,$expected] = $args;
        if ($this->race) { $this->race = false; $this->rows[$owner]['revision']++; }
        if ($this->rows[$owner]['revision'] !== $expected) { return 0; }
        $prior = $this->rows[$owner];
        $keep = strpos($sql,'previous_payload = payload,')===false;
        $this->rows[$owner] = ['revision'=>$expected+1,'payload'=>$this->corrupt_after_write?'{}':$payload,'payload_hash'=>$hash,'previous_payload'=>$keep?$prior['previous_payload']:$prior['payload'],'previous_revision'=>$keep?($prior['previous_revision']??($expected-1)):$expected,'previous_hash'=>$keep?$prior['previous_hash']:$prior['payload_hash'],'updated_at'=>$now];
        return 1;
    }
}
$GLOBALS['owner'] = 0;
$GLOBALS['admin'] = false;
$wpdb = new TestDB();
require __DIR__ . '/dtf-pedigree-storage/dtf-pedigree-storage.php';
$count = 0;
function check($ok, $label) { global $count; if (!$ok) { throw new RuntimeException($label); } $count++; }
function fixture() {
    return json_decode('{"format":"dtf-pedigree-project","schema":1,"records":{"P":{"identityId":"id-p","parents":["",""],"roles":false,"cultivar":false,"status":"unknown","note":""},"C":{"identityId":"id-c","parents":["P","P"],"roles":true,"cultivar":true,"status":"reported","note":""}},"reviews":{},"archivedReviews":{},"settings":{"cultivar":"C","record":"C","mode":"single","sheet":["C","(Blank)","(Blank)","(Blank)"],"reported":false,"sourceOnly":true,"leaves":true,"scallops":true,"strict":true,"requireReview":false}}');
}
function save_fixture($project, $revision) {
    return dtf_pedigree_put(new WP_REST_Request(json_encode(['expectedRevision'=>$revision,'project'=>$project,'owner_id'=>999])));
}
check(dtf_pedigree_permission()->data['status'] === 401, 'anonymous rejected');
$GLOBALS['owner']=11;
check(dtf_pedigree_permission()->data['status'] === 403, 'nonadmin rejected');
$GLOBALS['admin']=true;
check(dtf_pedigree_permission()->data['status']===503,'missing schema blocks authenticated access');
check(dtf_pedigree_verify_schema(),'expected columns and owner primary key verified');
$wpdb->schema_ok=false;
check(!dtf_pedigree_verify_schema(),'incorrect primary key rejected');
$wpdb->schema_ok=true;
$GLOBALS['options'][DTF_PEDIGREE_SCHEMA_OPTION]=DTF_PEDIGREE_DB_SCHEMA+1;
check(!dtf_pedigree_schema_ready(),'newer schema does not pass readiness');
$GLOBALS['options'][DTF_PEDIGREE_SCHEMA_OPTION]=DTF_PEDIGREE_DB_SCHEMA;
check(dtf_pedigree_permission()===true, 'admin accepted');
$p=fixture();
check(dtf_pedigree_validate($p),'fixture valid');
check(dtf_pedigree_get(new WP_REST_Request())->data['revision']===0,'empty account');
$r=save_fixture($p,0);
check($r->data['revision']===1 && $r->data['changed'] && $r->data['verified'], 'first save read-back verified');
check(isset($wpdb->rows[11])&&!isset($wpdb->rows[999]),'request owner ignored');
check(strpos($r->headers['Cache-Control'],'no-store')!==false,'private cache headers');
$p->exportedAt='different timestamp';
$writes=$wpdb->writes;
check(save_fixture($p,1)->data['changed']===false && $wpdb->writes===$writes,'unchanged save avoids write');
check(save_fixture($p,0)->data['status']===409,'stale save conflict');
$p->records->C->note='new note';
check(save_fixture($p,1)->data['revision']===2,'second save');
check(dtf_pedigree_previous(new WP_REST_Request())->data['project']->records->C->note==='','previous revision retained');
$GLOBALS['owner']=22;
check(dtf_pedigree_get(new WP_REST_Request())->data['project']===null,'account isolation');
check(dtf_pedigree_previous(new WP_REST_Request())->data['status']===404,'no cross-account recovery');
$GLOBALS['owner']=11;
$bad=fixture();$bad->records->P->identityId='id-c';
check(!dtf_pedigree_validate($bad),'duplicate ID rejected');
$bad=fixture();$bad->records->P->parents=['C',''];
check(!dtf_pedigree_validate($bad),'cycle rejected');
$bad=fixture();$bad->records->C->parents=['missing','P'];
check(!dtf_pedigree_validate($bad),'missing ancestor rejected');
$bad=fixture();$bad->records->C->parents=['','P'];
check(!dtf_pedigree_validate($bad),'incomplete established roles rejected');
$bad=fixture();$bad->settings->sheet=['C','C','C','missing'];
check(!dtf_pedigree_validate($bad),'invalid sheet rejected');
$wpdb->fail=true;
$p->records->C->note='failed write';
check(save_fixture($p,2)->data['status']===503,'write failure reported');
check(dtf_pedigree_get(new WP_REST_Request())->data['project']->records->C->note==='new note','failure preserved project');
$wpdb->fail=false;
$wpdb->race=true;
check(save_fixture($p,2)->data['status']===409,'atomic compare and swap rejected concurrent writer');
check(dtf_pedigree_get(new WP_REST_Request())->data['project']->records->C->note==='new note','race preserved payload');
check(dtf_pedigree_put(new WP_REST_Request(str_repeat('x',DTF_PEDIGREE_MAX_BYTES+1)))->data['status']===413,'oversize rejected');
$p->records->C->note='corrupt save';
$wpdb->corrupt_after_write=true;
check(save_fixture($p,3)->data['status']===503,'post-write content mismatch never acknowledges success');
check(dtf_pedigree_get(new WP_REST_Request())->data['status']===503,'corrupt payload rejected on load');
check(save_fixture($p,4)->data['status']===503,'same hash cannot hide corrupt payload');
check(dtf_pedigree_previous(new WP_REST_Request())->data['project']->records->C->note==='new note','prior valid payload recoverable');
$wpdb->corrupt_after_write=false;
$p->records->C->note='recovered';
check(save_fixture($p,4)->data['verified']===true,'explicit recovery write verified');
check(dtf_pedigree_get(new WP_REST_Request())->data['project']->records->C->note==='recovered','recovery content matches');
$previous=dtf_pedigree_previous(new WP_REST_Request());
check($previous->data['revision']===3 && $previous->data['integrityVerified']===true,'recovery preserves actual prior revision and hash');
check($previous->data['project']->records->C->note==='new note','recovery does not replace backup with corrupt data');
$wpdb->rows[11]['previous_payload']=json_encode(fixture());
check(dtf_pedigree_previous(new WP_REST_Request())->data['status']===503,'previous hash mismatch rejected');
echo "$count private-storage contract checks passed.\n";
