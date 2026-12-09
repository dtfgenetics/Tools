#include <Arduino.h>
#include <Wire.h>
#include <Adafruit_AS7341.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLE2902.h>
#include <esp_timer.h>
extern "C" {
#include "../../thc_meter.h"
}

static constexpr char SERVICE[] = "a1892c20-5f10-4c12-ae9d-8e24c4200010";
static constexpr char READING[] = "a1892c20-5f10-4c12-ae9d-8e24c4200011";
static constexpr uint8_t ATIME = 29;
static constexpr uint16_t ASTEP = 999;
static Adafruit_AS7341 sensor;
static thc_meter meter;
static portMUX_TYPE meterLock = portMUX_INITIALIZER_UNLOCKED;
static bool sensorReady = false;
static uint64_t clockMs() { return static_cast<uint64_t>(esp_timer_get_time()) / 1000; }

class ReadCallback final : public BLECharacteristicCallbacks {
    void onRead(BLECharacteristic *characteristic, esp_ble_gatts_cb_param_t *) override {
        uint8_t packet[16];
        portENTER_CRITICAL(&meterLock);
        const bool ok = thc_meter_read(&meter, clockMs(), packet);
        portEXIT_CRITICAL(&meterLock);
        if (ok) characteristic->setValue(packet, sizeof packet);
    }
};
class ServerCallback final : public BLEServerCallbacks {
    void onDisconnect(BLEServer *server) override { server->startAdvertising(); }
};
static ReadCallback readCallback;
static ServerCallback serverCallback;

static bool initSensor() {
    if (!sensor.begin()) return false;
    sensor.setATIME(ATIME);
    sensor.setASTEP(ASTEP);
    sensor.setGain(AS7341_GAIN_16X);
    return true;
}

void setup() {
    Serial.begin(115200);
    Wire.begin(21, 22);
    Wire.setTimeOut(100);
    thc_meter_init(&meter, THC_PPFD);
    BLEDevice::init("THC Light Lab Prototype");
    BLEServer *server = BLEDevice::createServer();
    server->setCallbacks(&serverCallback);
    BLEService *service = server->createService(SERVICE);
    BLECharacteristic *reading = service->createCharacteristic(READING, BLECharacteristic::PROPERTY_READ);
    reading->setAccessPermissions(ESP_GATT_PERM_READ);
    reading->setCallbacks(&readCallback);
    uint8_t initial[16];
    thc_meter_read(&meter, clockMs(), initial);
    reading->setValue(initial, sizeof initial);
    service->start();
    BLEAdvertising *advertising = BLEDevice::getAdvertising();
    advertising->addServiceUUID(SERVICE);
    advertising->setScanResponse(true);
    advertising->start();
    sensorReady = initSensor();
}

void loop() {
    if (!sensorReady) sensorReady = initSensor();
    const uint64_t start = clockMs();
    uint16_t counts[12] = {};
    const bool acquired = sensorReady && sensor.readAllChannels(counts);
    const uint64_t finish = clockMs();
    if (!acquired) sensorReady = false;
    // Even real raw sensor counts are NOT physical PPFD. No coefficients are bundled.
    // Publish an invalid v1 packet; the mobile decoder must reject it.
    portENTER_CRITICAL(&meterLock);
    if (acquired) thc_meter_sample(&meter, 0, start, false);
    else meter.valid = false;
    portEXIT_CRITICAL(&meterLock);
    // Only acquired data is emitted; 12 native SMUX slots preserve duplicated clear/NIR.
    if (acquired) {
        constexpr uint32_t fullScale = (uint32_t(ATIME) + 1) * (uint32_t(ASTEP) + 1);
        bool nearLimit = false;
        for (uint16_t n : counts) if (uint32_t(n) * 10 >= fullScale * 9) nearLimit = true;
        Serial.printf("{\"schema\":\"thc-as7341-raw@1\",\"startMs\":%llu,\"endMs\":%llu,\"atime\":%u,\"astep\":%u,\"gain\":16,\"nearAdcLimit\":%s,\"counts\":[",
            (unsigned long long)start, (unsigned long long)finish, unsigned(ATIME), unsigned(ASTEP), nearLimit ? "true" : "false");
        for (unsigned i = 0; i < 12; ++i) Serial.printf("%s%u", i ? "," : "", unsigned(counts[i]));
        Serial.println("]}");
    } else {
        Serial.println("{\"schema\":\"thc-as7341-fault@1\",\"reason\":\"acquisition_failed\"}");
    }
    delay(250);
}
