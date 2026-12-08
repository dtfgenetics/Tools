#ifndef THC_METER_H
#define THC_METER_H
#include <stdbool.h>
#include <stdint.h>

enum thc_basis { THC_PPFD = 1, THC_EPPFD = 2, THC_LUX = 3 };
typedef struct {
    uint8_t basis;
    uint32_t sequence, milli_value;
    uint64_t sampled_at_ms;
    bool has_sample, valid;
} thc_meter;

bool thc_meter_init(thc_meter *meter, enum thc_basis basis);
/* Call once per actual new sensor sample, not per GATT read.
 * Values use integer thousandths of the selected unit. */
bool thc_meter_sample(thc_meter *meter, uint32_t milli_value,
                      uint64_t sampled_at_ms, bool sensor_valid);
/* Encodes invalid/stale/future data with flags=0. Never fabricates a sample.
 * Returns false for a null pointer or uninitialized basis. */
bool thc_meter_read(const thc_meter *meter, uint64_t now_ms, uint8_t out[16]);
#endif
