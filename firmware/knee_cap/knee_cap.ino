// Smart Knee Cap - ESP32 + TCA9548A + 2 x MPU6050, angle sent over BLE.
// Arduino IDE: install the "esp32" board package. No extra libraries needed.

#include <Wire.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

// ---------- Settings: check these against your wiring ----------
const int SDA_PIN = 21;
const int SCL_PIN = 22;
const uint8_t THIGH_CHANNEL = 0;  // TCA9548A channel (SD0/SC0)
const uint8_t SHIN_CHANNEL = 1;   // TCA9548A channel (SD1/SC1)

// The sensor axis that points sideways through the knee (the hinge): 0=X, 1=Y, 2=Z.
// Both sensors must be mounted the same way round.
// If the angle barely changes when you bend the knee, try another value.
const int HINGE_AXIS = 1;

// These UUIDs must match web/src/bluetooth.js
#define SERVICE_UUID "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define COMMAND_UUID "6e400002-b5a3-f393-e0a9-e50e24dcca9e"  // website -> ESP32
#define ANGLE_UUID   "6e400003-b5a3-f393-e0a9-e50e24dcca9e"  // ESP32 -> website

const uint8_t TCA_ADDR = 0x70;
const uint8_t MPU_ADDR = 0x68;

struct Sensor {
  uint8_t channel;
  float biasG[3];  // gyro offset, degrees per second
  float tilt;      // filtered tilt about the hinge, degrees
  bool ready;      // false until woken and given a first tilt
};

Sensor thigh = {THIGH_CHANNEL, {0, 0, 0}, 0, false};
Sensor shin = {SHIN_CHANNEL, {0, 0, 0}, 0, false};

BLECharacteristic *angleChar;
volatile bool deviceConnected = false;
volatile bool calibrateRequested = false;
bool restartAdvertising = false;
bool calibrated = false;
float zeroOffset = 0;
unsigned long lastMicros = 0;
unsigned long lastSend = 0;

float wrap180(float a) {
  while (a > 180) a -= 360;
  while (a < -180) a += 360;
  return a;
}

bool selectChannel(uint8_t channel) {
  Wire.beginTransmission(TCA_ADDR);
  Wire.write(1 << channel);
  return Wire.endTransmission() == 0;
}

bool writeReg(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  Wire.write(value);
  return Wire.endTransmission() == 0;
}

bool wakeSensor(const Sensor &s) {
  return selectChannel(s.channel)
      && writeReg(0x6B, 0x00)   // wake up
      && writeReg(0x1A, 0x03)   // low-pass filter about 44 Hz
      && writeReg(0x1B, 0x08)   // gyro +/-500 deg/s
      && writeReg(0x1C, 0x00);  // accelerometer +/-2 g
}

// Reads acceleration in g and rotation in degrees per second.
bool readRaw(const Sensor &s, float acc[3], float gyro[3]) {
  if (!selectChannel(s.channel)) return false;
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(MPU_ADDR, (uint8_t)14) != 14) return false;

  int16_t v[7];
  for (int i = 0; i < 7; i++) {
    uint8_t hi = Wire.read();
    uint8_t lo = Wire.read();
    v[i] = (int16_t)((hi << 8) | lo);
  }
  for (int i = 0; i < 3; i++) {
    acc[i] = v[i] / 16384.0f;
    gyro[i] = v[i + 4] / 65.5f;  // v[3] is temperature
  }
  return true;
}

// Complementary filter: the gyro follows quick movement,
// the accelerometer slowly corrects the gyro's drift.
bool updateSensor(Sensor &s, float dt) {
  float acc[3], gyro[3];
  if (!s.ready && !wakeSensor(s)) return false;
  if (!readRaw(s, acc, gyro)) {
    s.ready = false;
    return false;
  }

  float accTilt = atan2(acc[(HINGE_AXIS + 1) % 3], acc[(HINGE_AXIS + 2) % 3]) * 180.0f / PI;
  if (!s.ready) {
    s.tilt = accTilt;
    s.ready = true;
    return true;
  }

  s.tilt = wrap180(s.tilt + (gyro[HINGE_AXIS] - s.biasG[HINGE_AXIS]) * dt);

  // Trust the accelerometer only when it reads close to 1 g (not jolting).
  float g = sqrt(acc[0] * acc[0] + acc[1] * acc[1] + acc[2] * acc[2]);
  if (g > 0.85f && g < 1.15f) {
    float k = dt / (0.5f + dt);  // 0.5 second time constant
    s.tilt = wrap180(s.tilt + k * wrap180(accTilt - s.tilt));
  }
  return true;
}

void sendText(const char *text) {
  angleChar->setValue((uint8_t *)text, strlen(text));
  if (deviceConnected) angleChar->notify();
  Serial.println(text);
}

// Hold the leg straight and still. Measures gyro offset and sets 0 degrees.
void calibrate() {
  const int N = 300;
  Sensor *sensors[2] = {&thigh, &shin};
  float sumG[2][3] = {{0}}, minG[2][3], maxG[2][3];
  float sumA[2][3] = {{0}};

  sendText("CAL:WAIT");
  for (int n = 0; n < N; n++) {
    for (int i = 0; i < 2; i++) {
      float acc[3], gyro[3];
      if (!sensors[i]->ready && !wakeSensor(*sensors[i])) { sendText("CAL:FAIL"); return; }
      if (!readRaw(*sensors[i], acc, gyro)) {
        sensors[i]->ready = false;
        sendText("CAL:FAIL");
        return;
      }
      for (int a = 0; a < 3; a++) {
        sumA[i][a] += acc[a];
        sumG[i][a] += gyro[a];
        if (n == 0 || gyro[a] < minG[i][a]) minG[i][a] = gyro[a];
        if (n == 0 || gyro[a] > maxG[i][a]) maxG[i][a] = gyro[a];
      }
    }
    delay(5);
  }

  for (int i = 0; i < 2; i++)
    for (int a = 0; a < 3; a++)
      if (maxG[i][a] - minG[i][a] > 6.0f) { sendText("CAL:MOVED"); return; }

  for (int i = 0; i < 2; i++) {
    for (int a = 0; a < 3; a++) sensors[i]->biasG[a] = sumG[i][a] / N;
    sensors[i]->tilt = atan2(sumA[i][(HINGE_AXIS + 1) % 3], sumA[i][(HINGE_AXIS + 2) % 3]) * 180.0f / PI;
    sensors[i]->ready = true;
  }
  zeroOffset = wrap180(shin.tilt - thigh.tilt);
  calibrated = true;
  sendText("CAL:OK");
}

class ServerEvents : public BLEServerCallbacks {
  void onConnect(BLEServer *) override { deviceConnected = true; }
  void onDisconnect(BLEServer *) override {
    deviceConnected = false;
    restartAdvertising = true;
  }
};

class CommandEvents : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c) override {
    if (c->getValue().length() > 0 && c->getValue()[0] == 'C') calibrateRequested = true;
  }
};

void setup() {
  Serial.begin(115200);
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(400000);

  BLEDevice::init("SmartKneeCap");
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ServerEvents());
  BLEService *service = server->createService(SERVICE_UUID);

  angleChar = service->createCharacteristic(
      ANGLE_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  angleChar->addDescriptor(new BLE2902());

  BLECharacteristic *command =
      service->createCharacteristic(COMMAND_UUID, BLECharacteristic::PROPERTY_WRITE);
  command->setCallbacks(new CommandEvents());

  service->start();
  BLEAdvertising *advertising = BLEDevice::getAdvertising();
  advertising->addServiceUUID(SERVICE_UUID);
  advertising->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.println("Ready: connect to SmartKneeCap");
  lastMicros = micros();
}

void loop() {
  if (restartAdvertising) {
    restartAdvertising = false;
    delay(200);
    BLEDevice::startAdvertising();
  }
  if (calibrateRequested || (Serial.available() && Serial.read() == 'C')) {
    calibrateRequested = false;
    calibrate();
    lastMicros = micros();
  }

  unsigned long now = micros();
  float dt = (now - lastMicros) / 1e6f;
  lastMicros = now;

  bool thighOk = updateSensor(thigh, dt);
  bool shinOk = updateSensor(shin, dt);

  if (millis() - lastSend >= 100) {  // 10 readings per second
    lastSend = millis();
    if (!thighOk) sendText("E:thigh");
    else if (!shinOk) sendText("E:shin");
    else if (!calibrated) sendText("U");
    else {
      char text[16];
      float angle = fabs(wrap180(shin.tilt - thigh.tilt - zeroOffset));
      snprintf(text, sizeof(text), "A:%.1f", angle);
      sendText(text);
    }
  }
  delay(5);
}
