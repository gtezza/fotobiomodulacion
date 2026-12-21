# Firmware ESP32

## Estructura
- src/main.cpp - Código principal del firmware

## Características
- Frecuencias: 5, 10, 20, 50, 100, 142 Hz
- WiFi IP Fija: 192.168.1.150 (configurable)
- WebSocket puerto 81
- Servidor web puerto 80

## Compilación
1. Abrir con Arduino IDE o PlatformIO
2. Instalar librerías: Adafruit SSD1306, DHT sensor, WebSockets
3. Seleccionar placa: ESP32 Dev Module
4. Compilar y subir
