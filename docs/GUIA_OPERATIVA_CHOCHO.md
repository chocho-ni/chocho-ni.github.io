# Guía Operativa — Chocho Admin (Meybol y Bianca)

## 1. Instalación única en el celular (iPhone / Android)
1. Abrir **https://chocho-ni.github.io/admin.html**.
2. Elegir el rol del teléfono:
   * **Meybol:** `Meybol — Admin General (Manicurista 1)` (registra `Admin_Mama`).
   * **Bianca:** `Bianca — Especialista (Manicurista 2)` (registra `Admin_Prima`).
3. Pegar el `API_TOKEN` secreto (solo se pide una vez) y tocar **Conectar y sincronizar**.
4. **Instalar como app:**
   * **iPhone (Safari):** Botón **Compartir** → **Agregar a pantalla de inicio**.
   * **Android (Chrome):** Menú `⋮` → **Instalar aplicación**.

---

## 2. Qué hacer cuando cae cada tipo de pedido

### Caso A: Pedido para Meybol (Manicurista 1) o Bianca (Manicurista 2)
* En **Agenda**, verás la tarjeta con la hora deseada, el estado (`Esperando anticipo 50%`), el monto del 50% y **`Recibido: <fecha/hora de entrada>`**.
* Cuando la clienta envíe el comprobante de transferencia por WhatsApp:
  1. Toca **`✓ Confirmar 50%`** (guarda la cita como `Confirmada` y registra la conversión para Meta Ads).
  2. Toca **`WhatsApp`** (o **`Copiar texto`**) para enviarle el mensaje de confirmación con su saldo pendiente.

### Caso B: Pedido con "Cualquiera" (a designar)
* La web asigna automáticamente la manicurista con menos carga libre en ese horario (`Meybol` o `Bianca`) para equilibrar el día.
* Si prefieren pasarla a la otra manicurista:
  1. Toca **`Reprogramar / Editar`**.
  2. Cambia **Manicurista** (`Meybol` / `Bianca`), revisa los **huecos libres ese día** y toca **Guardar cita**.

### Caso C: Pedido con horario "A consultar" o servicio con precio `0` ("Consultar")
* Aparece en el filtro **`A consultar`** y con estado **`Nueva`**.
* Coordina por WhatsApp el horario y el precio final con la clienta.
* Toca **`Reprogramar / Editar`**: asigna **Manicurista**, **Fecha**, **Hora inicio** (tocando uno de los huecos libres sugeridos), escribe el **Subtotal real (C$)** y cambia el estado a **`Esperando anticipo 50%`** (o **`Confirmada`** si ya transfirió).

---

## 3. Cómo mover / reprogramar una cita por acuerdo con la clienta
1. Toca **`Reprogramar / Editar`** en la cita.
2. En la parte superior verás cuándo entró el pedido (`Pedido recibido: ...`).
3. Elige la nueva **Fecha** (y/o **Manicurista**): abajo aparecerán los **huecos libres ese día** y una alerta automática si choca con otra cita.
4. Toca la nueva hora libre y presiona **Guardar cita**. El espacio anterior queda libre automáticamente en la tienda.

---

## 4. Cómo responder "¿Qué espacios tienen esta semana?"
1. Entra a la pestaña **`📆 Semana`** en la barra inferior.
2. Mira de un vistazo las citas y todos los horarios libres por día de **Meybol** y **Bianca**.
3. Toca **`Copiar espacios`** para pegar toda la disponibilidad de la semana en WhatsApp, o toca cualquier hora libre para agendar directo.

---

## 5. Rutina durante la atención y cierre del día
1. Cuando la clienta se sienta: toca **`▶ En silla`**.
2. Al terminar: toca **`★ Cobrar / Completar`**, si la clienta cambió o agregó servicios marca/desmarca en la lista de servicios realizados, suma cualquier extra (`+C$ 50`, `+C$ 100`, etc.) y toca **`★ Confirmar cobro y Completar`**. *(También puedes cambiar los servicios desde `Reprogramar / Editar`.)*
3. El **Resumen del día** y la pestaña **📈 ROAS** se actualizan automáticamente para ambas en Google Sheets (toca **`↻ Sincronizar`** cuando quieras refrescar cambios hechos en el otro teléfono).
