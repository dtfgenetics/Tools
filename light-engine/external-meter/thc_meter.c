#include "thc_meter.h"
#include <stddef.h>
#include <string.h>

static bool basis_valid(uint8_t basis) {
    return basis == THC_PPFD || basis == THC_EPPFD || basis == THC_LUX;
}
static void put32(uint8_t *out, uint32_t value) {
    for (unsigned i = 0; i < 4; ++i) out[i] = (uint8_t)(value >> (8 * i));
}
bool thc_meter_init(thc_meter *meter, enum thc_basis basis) {
    if (!meter || (basis != THC_PPFD && basis != THC_EPPFD && basis != THC_LUX)) return false;
    memset(meter, 0, sizeof *meter);
    meter->basis = (uint8_t)basis;
    return true;
}
bool thc_meter_sample(thc_meter *meter, uint32_t value, uint64_t timestamp, bool valid) {
    if (!meter || !basis_valid(meter->basis)) return false;
    if (meter->sequence == UINT32_MAX ||
        (meter->has_sample && timestamp <= meter->sampled_at_ms)) {
        meter->valid = false;
        return false;
    }
    meter->sequence++;
    meter->sampled_at_ms = timestamp;
    meter->has_sample = true;
    meter->milli_value = value;
    meter->valid = valid && value <= (meter->basis == THC_LUX ? 200000000u : 20000000u);
    return true;
}
bool thc_meter_read(const thc_meter *meter, uint64_t now, uint8_t out[16]) {
    if (!meter || !out || !basis_valid(meter->basis)) return false;
    memset(out, 0, 16);
    out[0] = 1;
    out[1] = meter->basis;
    uint64_t age = UINT32_MAX;
    if (meter->has_sample && now >= meter->sampled_at_ms)
        age = now - meter->sampled_at_ms;
    bool valid = meter->has_sample && meter->valid && age <= 1500;
    out[2] = valid ? 1 : 0;
    put32(out + 4, meter->sequence);
    put32(out + 8, valid ? meter->milli_value : 0);
    put32(out + 12, age > UINT32_MAX ? UINT32_MAX : (uint32_t)age);
    return true;
}
