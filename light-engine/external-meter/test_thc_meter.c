#include "thc_meter.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    thc_meter m;
    uint8_t packet[16];
    const uint8_t expected[16] = {1,1,1,0,1,0,0,0,0,0x35,0x0c,0,100,0,0,0};
    assert(!thc_meter_init(&m, (enum thc_basis)4));
    assert(thc_meter_init(&m, THC_PPFD));
    assert(thc_meter_read(&m, 0, packet) && packet[2] == 0);
    assert(thc_meter_sample(&m, 800000, 1000, true));
    assert(thc_meter_read(&m, 1100, packet) && memcmp(packet, expected, 16) == 0);
    assert(thc_meter_read(&m, 2500, packet) && packet[2] == 1 && packet[4] == 1);
    assert(thc_meter_read(&m, 2501, packet) && packet[2] == 0);
    assert(thc_meter_read(&m, 999, packet) && packet[2] == 0);
    assert(!thc_meter_sample(&m, 800000, 1000, true));
    assert(thc_meter_read(&m, 1100, packet) && packet[2] == 0);
    assert(thc_meter_sample(&m, 20000001, 2000, true));
    assert(thc_meter_read(&m, 2100, packet) && packet[2] == 0);
    assert(thc_meter_sample(&m, 1000, 3000, false));
    assert(thc_meter_read(&m, 3100, packet) && packet[2] == 0);
    assert(thc_meter_sample(&m, 0, 4000, true));
    assert(thc_meter_read(&m, 4000, packet) && packet[2] == 1 && packet[4] == 4);
    m.sequence = UINT32_MAX;
    assert(!thc_meter_sample(&m, 1000, 5000, true));
    assert(thc_meter_read(&m, 5000, packet) && packet[2] == 0);
    assert(thc_meter_init(&m, THC_LUX));
    assert(thc_meter_sample(&m, 200000000, 10, true));
    assert(thc_meter_read(&m, 10, packet) && packet[1] == 3 && packet[2] == 1);
    assert(thc_meter_sample(&m, 200000001, 20, true));
    assert(thc_meter_read(&m, 20, packet) && packet[2] == 0);
    assert(thc_meter_init(&m, THC_EPPFD));
    assert(thc_meter_sample(&m, 20000000, 10, true));
    assert(thc_meter_read(&m, 10, packet) && packet[1] == 2 && packet[2] == 1);
    puts("26 external-meter encoder assertions passed");
    return 0;
}
