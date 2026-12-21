# Frontend Web - FotoBioPremium

## Estructura
- index.html - UI principal
- js/api.js - Cliente HTTP dual (Flask + ESP32)
- js/app.js - Controlador principal
- js/fotobio.js - Controlador de fotobiomodulación
- js/ui.js - Helpers de UI

## Modo dual
- **Simulación**: Funciona sin hardware
- **ESP32 Real**: Se conecta a http://192.168.1.150",
    ",
    
5, 10, 20, 50, 100, 142 Hz

## Colores de LED
- IR (850nm) - Canal A
- Azul (450nm) - Canal B
- Rojo (660nm) - Canal C
- Verde (530nm) - **Fase 2** (deshabilitado)
