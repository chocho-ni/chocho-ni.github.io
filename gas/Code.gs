/**
 * Chocho Salon de Unas - Backend API (Google Apps Script)
 * Arquitectura $0: Google Sheets como fuente unica de verdad + Drive para imagenes + Script Properties para API_TOKEN.
 */

var DEFAULT_SPREADSHEET_ID = '19uGB0DS2hZaqYP3nC0z0aisNVEzesrg-49tg80Yewh8';
var DEFAULT_SERVICIOS_FOLDER_ID = '1mHYCbwJrzOFXi2QJ7hPFzkT7a5cJuYBT';
var TZ = 'America/Managua';
var SPECIALISTS = ['Meybol', 'Bianca'];
var WHATSAPP_SALON = '50586661440';
var SLOT_STEP_MIN = 30;
var SAME_DAY_LEAD_MIN = 30;
var VALID_STATUSES = [
  'Nueva',
  'Esperando anticipo 50%',
  'Confirmada',
  'En atención',
  'Completada',
  'Liberada / Expirada',
  'Cancelada'
];
var INACTIVE_BOOKING_STATUSES = {
  'Liberada / Expirada': true,
  'Cancelada': true
};

// ============================================================================
// HTTP ENTRYPOINTS
// ============================================================================

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = String(params.action || 'ping').trim();

    if (action === 'ping') {
      return jsonOut_({ ok: true, service: 'chocho-api', ts: new Date().toISOString() });
    }
    if (action === 'publicInit') {
      return jsonOut_(handlePublicInit_());
    }
    if (action === 'slots') {
      return jsonOut_(handleGetSlots_(params));
    }
    if (action === 'dpaFeed') {
      return handleDpaFeedCsv_();
    }

    // Rutas privadas (requieren API_TOKEN)
    checkToken_(params.token);

    if (action === 'adminSync') {
      return jsonOut_(handleAdminSync_());
    }
    if (action === 'exportAdsCsv') {
      return handleExportAdsCsv_();
    }

    return jsonOut_({ ok: false, error: 'UNKNOWN_ACTION', message: 'Acción GET desconocida: ' + action });
  } catch (err) {
    return jsonError_(err);
  }
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    var action = String(payload.action || '').trim();

    // Ruta pública: creación de cita desde index.html
    if (action === 'createBooking') {
      return jsonOut_(handleCreateBooking_(payload, 'Web_Cliente', false));
    }

    // Todas las demás rutas POST son privadas y exigen API_TOKEN
    checkToken_(payload.token);

    if (action === 'adminCreateBooking') {
      var orig = normalizeAdminOrigin_(payload.origen);
      return jsonOut_(handleCreateBooking_(payload, orig, Boolean(payload.forceSlot)));
    }
    if (action === 'adminUpdateBooking') {
      return jsonOut_(handleAdminUpdateBooking_(payload));
    }
    if (action === 'adminSaveService') {
      return jsonOut_(handleAdminSaveService_(payload));
    }
    if (action === 'adminDeleteService') {
      return jsonOut_(handleAdminDeleteService_(payload));
    }
    if (action === 'adminUploadImage') {
      return jsonOut_(handleAdminUploadImage_(payload));
    }
    if (action === 'adminSaveAvailability') {
      return jsonOut_(handleAdminSaveAvailability_(payload));
    }
    if (action === 'adminDeleteAvailability') {
      return jsonOut_(handleAdminDeleteAvailability_(payload));
    }
    if (action === 'adminSaveAdSpend') {
      return jsonOut_(handleAdminSaveAdSpend_(payload));
    }
    if (action === 'adminSaveConfig') {
      return jsonOut_(handleAdminSaveConfig_(payload));
    }

    return jsonOut_({ ok: false, error: 'UNKNOWN_ACTION', message: 'Acción POST desconocida: ' + action });
  } catch (err) {
    return jsonError_(err);
  }
}

// ============================================================================
// SEGURIDAD Y CONFIGURACIÓN
// ============================================================================

function autorizarPermisos() {
  var ss = getSpreadsheet_();
  var folder = getServiciosFolder_();
  Logger.log('OK Sheet: ' + ss.getName() + ' | Folder: ' + folder.getName());
  return { ok: true, sheet: ss.getName(), folder: folder.getName() };
}

function getExpectedToken_() {
  var raw = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
  return raw ? String(raw).trim() : '';
}

function checkToken_(provided) {
  var expected = getExpectedToken_();
  if (!expected) {
    throw new Error('CONFIG_ERROR: API_TOKEN no está configurado en Script Properties');
  }
  var clean = provided ? String(provided).trim() : '';
  if (!clean || clean !== expected) {
    throw new Error('UNAUTHORIZED: Token inválido o faltante');
  }
}

function getSpreadsheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID') || DEFAULT_SPREADSHEET_ID;
  return SpreadsheetApp.openById(id.trim());
}

function getServiciosFolder_() {
  var id = PropertiesService.getScriptProperties().getProperty('DRIVE_SERVICIOS_FOLDER_ID') || DEFAULT_SERVICIOS_FOLDER_ID;
  return DriveApp.getFolderById(id.trim());
}

function getPublicConfig_() {
  var props = PropertiesService.getScriptProperties();
  var paymentJson = props.getProperty('PAYMENT_INFO');
  var paymentInfo = {
    method: 'Transferencia bancaria',
    accounts: [],
    note: 'Solicita los datos de cuenta vigentes por WhatsApp si aún no aparecen aquí.'
  };
  if (paymentJson) {
    try {
      var parsed = JSON.parse(paymentJson);
      if (parsed && typeof parsed === 'object') paymentInfo = parsed;
    } catch (_) {}
  }
  var wa = props.getProperty('WHATSAPP_SALON') || WHATSAPP_SALON;
  if (wa === '505866611440') wa = WHATSAPP_SALON;
  return {
    brand: 'Chocho',
    currency: 'NIO',
    currency_symbol: 'C$',
    whatsapp: wa,
    pixel_id: props.getProperty('META_PIXEL_ID') || '',
    specialists: SPECIALISTS,
    payment_info: paymentInfo
  };
}

// ============================================================================
// HANDLERS PÚBLICOS (SIN PII)
// ============================================================================

function handlePublicInit_() {
  var ss = getSpreadsheet_();
  var services = readSheetObjects_(ss.getSheetByName('Servicios'))
    .filter(function (s) {
      return String(s.availability || '').toLowerCase() !== 'discontinued' &&
             String(s.availability || '').toLowerCase() !== 'hidden';
    })
    .map(function (s) {
      return {
        id: s.id,
        title: s.title,
        description: s.description,
        price: toNumber_(s.price, 0),
        duration_min: toNumber_(s.duration_min, 60),
        availability: s.availability || 'in stock',
        condition: s.condition || 'new',
        link: s.link || '',
        image_link: s.image_link || '',
        brand: s.brand || 'Chocho',
        custom_label_0: s.custom_label_0 || 'General'
      };
    });

  var availRows = readSheetObjects_(ss.getSheetByName('Disponibilidad'));
  var bufferMin = getBufferMin_(availRows);

  return {
    ok: true,
    config: getPublicConfig_(),
    buffer_min: bufferMin,
    services: services
  };
}

function handleGetSlots_(params) {
  var dateStr = normDate_(params.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error('VALIDATION_ERROR: Parámetro date inválido (use YYYY-MM-DD)');
  }
  var specialistPref = String(params.specialist || 'Cualquiera').trim();
  var durationMin = Math.max(15, Math.min(480, toNumber_(params.duration, 60)));
  var party = toNumber_(params.party, 1);

  var ss = getSpreadsheet_();
  var availRows = readSheetObjects_(ss.getSheetByName('Disponibilidad'));
  var bufferMin = getBufferMin_(availRows);
  var bookings = readSheetObjects_(ss.getSheetByName('Citas'));

  var slots;
  if (party === 2) {
    var dur2 = Math.max(15, Math.min(480, toNumber_(params.duration2, durationMin)));
    var res1 = computeAvailableSlots_(dateStr, SPECIALISTS[0], durationMin, bufferMin, availRows, bookings, true);
    var res2 = computeAvailableSlots_(dateStr, SPECIALISTS[1], dur2, bufferMin, availRows, bookings, true);
    var map2 = {};
    res2.slots.forEach(function (s) { map2[s.time] = true; });
    slots = res1.slots.filter(function (s) { return map2[s.time]; }).map(function (s) {
      return { time: s.time, specialists: SPECIALISTS.slice() };
    });
  } else {
    slots = computeAvailableSlots_(dateStr, specialistPref, durationMin, bufferMin, availRows, bookings, true).slots;
  }

  // Devolver exclusivamente horarios libres — cero datos personales
  return {
    ok: true,
    date: dateStr,
    specialist: party === 2 ? 'Pareja' : specialistPref,
    party: party,
    duration_min: durationMin,
    buffer_min: bufferMin,
    slots: slots
  };
}

// ============================================================================
// HANDLERS PRIVADOS (ADMIN)
// ============================================================================

function handleAdminSync_() {
  var ss = getSpreadsheet_();
  var services = readSheetObjects_(ss.getSheetByName('Servicios')).map(function (s) {
    return {
      id: s.id,
      title: s.title,
      description: s.description,
      price: toNumber_(s.price, 0),
      duration_min: toNumber_(s.duration_min, 0),
      availability: s.availability || 'in stock',
      condition: s.condition || 'new',
      link: s.link || '',
      image_link: s.image_link || '',
      brand: s.brand || 'Chocho',
      custom_label_0: s.custom_label_0 || '',
      sales_count: toNumber_(s.sales_count, 0),
      revenue_total: toNumber_(s.revenue_total, 0)
    };
  });

  var bookings = readSheetObjects_(ss.getSheetByName('Citas')).map(function (b) {
    return {
      booking_id: b.booking_id,
      created_at: normIso_(b.created_at),
      origen: b.origen,
      customer_name: b.customer_name,
      phone: String(b.phone || ''),
      specialist: b.specialist,
      service_ids: b.service_ids,
      services_summary: b.services_summary,
      addons_summary: b.addons_summary,
      date: normDate_(b.date),
      start_time: String(b.start_time || '').trim().toUpperCase() === 'CONSULTAR' ? 'CONSULTAR' : normTime_(b.start_time),
      end_time: String(b.end_time || '').trim().toUpperCase() === 'CONSULTAR' ? 'CONSULTAR' : normTime_(b.end_time),
      total_duration_min: toNumber_(b.total_duration_min, 0),
      subtotal: toNumber_(b.subtotal, 0),
      advance_required: toNumber_(b.advance_required, 0),
      remaining_balance: toNumber_(b.remaining_balance, 0),
      status: b.status,
      utm_source: b.utm_source || '',
      utm_medium: b.utm_medium || '',
      utm_campaign: b.utm_campaign || '',
      utm_content: b.utm_content || '',
      utm_term: b.utm_term || '',
      fbclid: b.fbclid || '',
      event_id: b.event_id || '',
      notes: b.notes || ''
    };
  });

  var availability = readSheetObjects_(ss.getSheetByName('Disponibilidad')).map(function (a) {
    return {
      id: a.id,
      type: a.type,
      specialist: a.specialist,
      day_of_week: String(a.day_of_week || ''),
      date: normDate_(a.date),
      start_time: normTime_(a.start_time),
      end_time: normTime_(a.end_time),
      lunch_start: normTime_(a.lunch_start),
      lunch_end: normTime_(a.lunch_end),
      buffer_min: toNumber_(a.buffer_min, 15),
      active: toBool_(a.active),
      notes: a.notes || ''
    };
  });

  var adEvents = readSheetObjects_(ss.getSheetByName('Eventos_Ads')).map(function (ev) {
    return {
      event_id: ev.event_id,
      created_at: normIso_(ev.created_at),
      event_name: ev.event_name,
      booking_id: ev.booking_id,
      value: toNumber_(ev.value, 0),
      currency: ev.currency || 'NIO',
      utm_source: ev.utm_source || '',
      utm_medium: ev.utm_medium || '',
      utm_campaign: ev.utm_campaign || '',
      utm_content: ev.utm_content || '',
      utm_term: ev.utm_term || '',
      fbclid: ev.fbclid || '',
      phone: String(ev.phone || ''),
      status: ev.status || ''
    };
  });

  var adSpend = readSheetObjects_(ss.getSheetByName('Gasto_Ads')).map(function (sp) {
    return {
      id: sp.id,
      period_start: normDate_(sp.period_start),
      period_end: normDate_(sp.period_end),
      utm_campaign: sp.utm_campaign || '',
      amount_spent: toNumber_(sp.amount_spent, 0),
      currency: sp.currency || 'NIO',
      platform: sp.platform || 'Meta Ads',
      notes: sp.notes || ''
    };
  });

  return {
    ok: true,
    synced_at: new Date().toISOString(),
    config: getPublicConfig_(),
    valid_statuses: VALID_STATUSES,
    services: services,
    bookings: bookings,
    availability: availability,
    ad_events: adEvents,
    ad_spend: adSpend
  };
}

function summarizeServices_(srvMap, ids, fallbackSummary) {
  var totalDuration = 0;
  var subtotal = 0;
  var summaryParts = [];
  var hasUnpriced = false;

  ids.forEach(function (id) {
    var srv = srvMap[id];
    if (!srv) return;
    var dur = toNumber_(srv.duration_min, 0);
    totalDuration += (dur > 0 ? dur : 60);
    var pr = toNumber_(srv.price, 0);
    if (pr <= 0) hasUnpriced = true;
    subtotal += pr;
    summaryParts.push(srv.title);
  });

  if (totalDuration <= 0) totalDuration = 60;
  return {
    totalDuration: totalDuration,
    subtotal: subtotal,
    servicesSummary: summaryParts.length ? summaryParts.join(' + ') : (fallbackSummary || 'Servicio personalizado'),
    hasUnpriced: hasUnpriced
  };
}

function parseIdList_(raw) {
  return Array.isArray(raw)
    ? raw.map(function (x) { return String(x).trim(); }).filter(Boolean)
    : String(raw || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
}

function handleCreateBooking_(payload, origen, forceSlot) {
  var customerName = String(payload.customer_name || '').trim();
  var phone = normalizePhone_(payload.phone);
  var dateStr = normDate_(payload.date);
  var rawStart = String(payload.start_time || '').trim().toUpperCase();
  var isConsultSlot = (rawStart === 'CONSULTAR');
  var startTime = isConsultSlot ? 'CONSULTAR' : normTime_(rawStart);
  var specialistPref = String(payload.specialist || 'Cualquiera').trim();
  var isCouple = Number(payload.party) === 2;
  var serviceIds = parseIdList_(payload.service_ids);

  if (!customerName) throw new Error('VALIDATION_ERROR: Ingresa tu nombre');
  if (!phone || phone.length < 7) throw new Error('VALIDATION_ERROR: Ingresa un número de WhatsApp válido');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) throw new Error('VALIDATION_ERROR: Fecha inválida');
  if (!isConsultSlot && !/^\d{2}:\d{2}$/.test(startTime)) throw new Error('VALIDATION_ERROR: Hora de inicio inválida');
  if (!serviceIds.length && !payload.custom_summary) {
    throw new Error('VALIDATION_ERROR: Selecciona al menos un servicio');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var srvSheet = ss.getSheetByName('Servicios');
    var citaSheet = ss.getSheetByName('Citas');
    var availSheet = ss.getSheetByName('Disponibilidad');

    var services = readSheetObjects_(srvSheet);
    var srvMap = {};
    services.forEach(function (s) { srvMap[String(s.id)] = s; });

    var s1 = summarizeServices_(srvMap, serviceIds, String(payload.custom_summary || 'Servicio personalizado'));
    var totalDuration = s1.totalDuration;
    var subtotal = s1.subtotal;
    var hasUnpriced = s1.hasUnpriced;
    var servicesSummary = s1.servicesSummary;

    if (payload.custom_duration_min) {
      totalDuration = Math.max(15, toNumber_(payload.custom_duration_min, totalDuration));
    }
    if (payload.custom_subtotal !== undefined && payload.custom_subtotal !== null && payload.custom_subtotal !== '') {
      subtotal = Math.max(0, toNumber_(payload.custom_subtotal, subtotal));
    }

    var addonsSummary = String(payload.addons_summary || '').trim();
    var availRows = readSheetObjects_(availSheet);
    var bufferMin = getBufferMin_(availRows);
    var existingBookings = readSheetObjects_(citaSheet);
    var enforceLead = (origen === 'Web_Cliente');
    var now = new Date();
    var baseBookingId = generateBookingId_(now);

    if (isCouple) {
      var serviceIds2 = parseIdList_(payload.service_ids_2);
      if (!serviceIds2.length) serviceIds2 = serviceIds.slice();
      var s2 = summarizeServices_(srvMap, serviceIds2, servicesSummary);
      var partnerName = String(payload.partner_name || (customerName + ' (Acompañante)')).trim();

      var spec1 = SPECIALISTS[0];
      var spec2 = SPECIALISTS[1];
      if (!forceSlot && !isConsultSlot) {
        var c1 = computeAvailableSlots_(dateStr, spec1, totalDuration, bufferMin, availRows, existingBookings, enforceLead);
        var c2 = computeAvailableSlots_(dateStr, spec2, s2.totalDuration, bufferMin, availRows, existingBookings, enforceLead);
        var has1 = c1.slots.some(function (x) { return x.time === startTime; });
        var has2 = c2.slots.some(function (x) { return x.time === startTime; });
        if (!has1 || !has2) {
          return {
            ok: false,
            error: 'SLOT_UNAVAILABLE',
            message: 'Ese horario ya no tiene espacio simultáneo para 2 personas. Elige otro horario.'
          };
        }
      }

      var end1 = isConsultSlot ? 'CONSULTAR' : minToTime_(timeToMin_(startTime) + totalDuration);
      var end2 = isConsultSlot ? 'CONSULTAR' : minToTime_(timeToMin_(startTime) + s2.totalDuration);
      var adv1 = round2_(subtotal * 0.5);
      var adv2 = round2_(s2.subtotal * 0.5);
      var combSub = round2_(subtotal + s2.subtotal);
      var combAdv = round2_(combSub * 0.5);
      var combRem = round2_(combSub - combAdv);
      var coupleStatus = (isConsultSlot || combAdv <= 0) ? 'Nueva' : 'Esperando anticipo 50%';
      var coupleNote = String(payload.notes || '').trim();
      coupleNote = (coupleNote ? coupleNote + ' | ' : '') + '[Cita simultánea 2 personas · Grupo ' + baseBookingId + ']' +
        (isConsultSlot ? ' [Solicitud de horario a consultar]' : '');

      var evt1 = String(payload.event_id || ('evt_' + baseBookingId + '_A'));
      var evt2 = 'evt_' + baseBookingId + '_B';

      var row1 = {
        booking_id: baseBookingId + '-A', created_at: now.toISOString(), origen: origen,
        customer_name: customerName, phone: "'" + phone, specialist: spec1,
        service_ids: serviceIds.join(','), services_summary: servicesSummary, addons_summary: addonsSummary,
        date: "'" + dateStr, start_time: "'" + startTime, end_time: "'" + end1,
        total_duration_min: totalDuration, subtotal: subtotal, advance_required: adv1, remaining_balance: round2_(subtotal - adv1),
        status: coupleStatus, utm_source: String(payload.utm_source || ''), utm_medium: String(payload.utm_medium || ''),
        utm_campaign: String(payload.utm_campaign || ''), utm_content: String(payload.utm_content || ''),
        utm_term: String(payload.utm_term || ''), fbclid: String(payload.fbclid || ''), event_id: evt1, notes: coupleNote
      };
      var row2 = {
        booking_id: baseBookingId + '-B', created_at: now.toISOString(), origen: origen,
        customer_name: partnerName, phone: "'" + phone, specialist: spec2,
        service_ids: serviceIds2.join(','), services_summary: s2.servicesSummary, addons_summary: addonsSummary,
        date: "'" + dateStr, start_time: "'" + startTime, end_time: "'" + end2,
        total_duration_min: s2.totalDuration, subtotal: s2.subtotal, advance_required: adv2, remaining_balance: round2_(s2.subtotal - adv2),
        status: coupleStatus, utm_source: String(payload.utm_source || ''), utm_medium: String(payload.utm_medium || ''),
        utm_campaign: String(payload.utm_campaign || ''), utm_content: String(payload.utm_content || ''),
        utm_term: String(payload.utm_term || ''), fbclid: String(payload.fbclid || ''), event_id: evt2, notes: coupleNote
      };

      appendObjectRow_(citaSheet, row1);
      appendObjectRow_(citaSheet, row2);

      return {
        ok: true,
        party: 2,
        combined_subtotal: combSub,
        combined_advance: combAdv,
        combined_remaining: combRem,
        booking: {
          booking_id: row1.booking_id, origen: origen, customer_name: customerName, phone: phone,
          specialist: spec1, service_ids: row1.service_ids, services_summary: servicesSummary, addons_summary: addonsSummary,
          date: dateStr, start_time: startTime, end_time: end1, total_duration_min: totalDuration,
          subtotal: subtotal, advance_required: adv1, remaining_balance: row1.remaining_balance,
          status: coupleStatus, event_id: evt1, has_unpriced: hasUnpriced || s2.hasUnpriced
        },
        partner_booking: {
          booking_id: row2.booking_id, customer_name: partnerName, specialist: spec2,
          service_ids: row2.service_ids, services_summary: s2.servicesSummary,
          date: dateStr, start_time: startTime, end_time: end2, total_duration_min: s2.totalDuration,
          subtotal: s2.subtotal, advance_required: adv2
        }
      };
    }

    var assignedSpecialist = specialistPref;
    if (!forceSlot && !isConsultSlot) {
      var check = computeAvailableSlots_(dateStr, specialistPref, totalDuration, bufferMin, availRows, existingBookings, enforceLead);
      var matchedSlot = null;
      for (var i = 0; i < check.slots.length; i++) {
        if (check.slots[i].time === startTime) {
          matchedSlot = check.slots[i];
          break;
        }
      }
      if (!matchedSlot || !matchedSlot.specialists.length) {
        return {
          ok: false,
          error: 'SLOT_UNAVAILABLE',
          message: 'Ese horario acaba de ocuparse. Por favor selecciona otro horario disponible.'
        };
      }
      assignedSpecialist = (specialistPref !== 'Cualquiera' && matchedSlot.specialists.indexOf(specialistPref) !== -1)
        ? specialistPref
        : pickBalancedSpecialist_(matchedSlot.specialists, existingBookings, dateStr);
    } else if (assignedSpecialist === 'Cualquiera') {
      assignedSpecialist = isConsultSlot ? 'Por asignar' : SPECIALISTS[0];
    }

    var endTime = isConsultSlot ? 'CONSULTAR' : minToTime_(timeToMin_(startTime) + totalDuration);
    var advance = round2_(subtotal * 0.5);
    var remaining = round2_(subtotal - advance);

    var initialStatus = payload.status && VALID_STATUSES.indexOf(payload.status) !== -1
      ? payload.status
      : ((isConsultSlot || advance <= 0) ? 'Nueva' : 'Esperando anticipo 50%');

    var bookingId = baseBookingId;
    var eventId = String(payload.event_id || ('evt_' + bookingId + '_' + Math.floor(Math.random() * 9000 + 1000))).trim();
    var baseNote = String(payload.notes || (hasUnpriced ? 'Incluye servicio con precio a consultar.' : ''));
    if (isConsultSlot) {
      baseNote = (baseNote ? baseNote + ' | ' : '') + '[Solicitud de horario a consultar]';
    }

    var rowObj = {
      booking_id: bookingId,
      created_at: now.toISOString(),
      origen: origen,
      customer_name: customerName,
      phone: "'" + phone,
      specialist: assignedSpecialist,
      service_ids: serviceIds.join(','),
      services_summary: servicesSummary,
      addons_summary: addonsSummary,
      date: "'" + dateStr,
      start_time: "'" + startTime,
      end_time: "'" + endTime,
      total_duration_min: totalDuration,
      subtotal: subtotal,
      advance_required: advance,
      remaining_balance: remaining,
      status: initialStatus,
      utm_source: String(payload.utm_source || ''),
      utm_medium: String(payload.utm_medium || ''),
      utm_campaign: String(payload.utm_campaign || ''),
      utm_content: String(payload.utm_content || ''),
      utm_term: String(payload.utm_term || ''),
      fbclid: String(payload.fbclid || ''),
      event_id: eventId,
      notes: baseNote
    };

    appendObjectRow_(citaSheet, rowObj);

    if (initialStatus === 'Confirmada') {
      recordAdEventOnce_(ss, rowObj, 'Schedule');
    }

    return {
      ok: true,
      booking: {
        booking_id: bookingId,
        origen: origen,
        customer_name: customerName,
        phone: phone,
        specialist: assignedSpecialist,
        service_ids: serviceIds.join(','),
        services_summary: servicesSummary,
        addons_summary: addonsSummary,
        date: dateStr,
        start_time: startTime,
        end_time: endTime,
        total_duration_min: totalDuration,
        subtotal: subtotal,
        advance_required: advance,
        remaining_balance: remaining,
        status: initialStatus,
        event_id: eventId,
        has_unpriced: hasUnpriced
      }
    };
  } finally {
    lock.releaseLock();
  }
}

function handleAdminUpdateBooking_(payload) {
  var bookingId = String(payload.booking_id || '').trim();
  if (!bookingId) throw new Error('VALIDATION_ERROR: booking_id requerido');

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var citaSheet = ss.getSheetByName('Citas');
    var found = findRowByKey_(citaSheet, 'booking_id', bookingId);
    if (!found) throw new Error('NOT_FOUND: Cita no encontrada (' + bookingId + ')');

    var prevStatus = String(found.obj.status || '');
    var updated = Object.assign({}, found.obj);

    if (payload.customer_name !== undefined && String(payload.customer_name).trim()) {
      updated.customer_name = String(payload.customer_name).trim();
    }
    if (payload.phone !== undefined && String(payload.phone).trim()) {
      updated.phone = "'" + normalizePhone_(payload.phone);
    }
    if (payload.status !== undefined) {
      if (VALID_STATUSES.indexOf(payload.status) === -1) {
        throw new Error('VALIDATION_ERROR: Estado inválido');
      }
      updated.status = payload.status;
    }
    if (payload.specialist !== undefined && payload.specialist !== '') {
      updated.specialist = String(payload.specialist).trim();
    }
    if (payload.date !== undefined && payload.date !== '') {
      updated.date = "'" + normDate_(payload.date);
    }
    if (payload.start_time !== undefined && payload.start_time !== '') {
      var rawNewSt = String(payload.start_time).replace(/^'/, '').trim().toUpperCase();
      var dur = toNumber_(payload.total_duration_min || updated.total_duration_min, 60);
      if (rawNewSt === 'CONSULTAR') {
        updated.start_time = "'CONSULTAR";
        updated.end_time = "'CONSULTAR";
      } else {
        var st = normTime_(rawNewSt);
        updated.start_time = "'" + st;
        updated.end_time = "'" + minToTime_(timeToMin_(st) + dur);
      }
      updated.total_duration_min = dur;
    } else if (payload.total_duration_min !== undefined && payload.total_duration_min !== '') {
      var cleanCurSt = String(updated.start_time || '').replace(/^'/, '').trim().toUpperCase();
      var durOnly = toNumber_(payload.total_duration_min, 60);
      updated.total_duration_min = durOnly;
      if (cleanCurSt && cleanCurSt !== 'CONSULTAR') {
        var stNorm = normTime_(cleanCurSt);
        if (stNorm) updated.end_time = "'" + minToTime_(timeToMin_(stNorm) + durOnly);
      }
    }
    if (payload.subtotal !== undefined && payload.subtotal !== '') {
      var sub = Math.max(0, toNumber_(payload.subtotal, 0));
      updated.subtotal = sub;
      updated.advance_required = round2_(sub * 0.5);
      updated.remaining_balance = round2_(sub - updated.advance_required);
    }
    if (payload.notes !== undefined) {
      updated.notes = String(payload.notes);
    }
    if (payload.addons_summary !== undefined) {
      updated.addons_summary = String(payload.addons_summary);
    }
    if (payload.service_ids !== undefined) {
      var updIds = Array.isArray(payload.service_ids)
        ? payload.service_ids.map(function (x) { return String(x).trim(); }).filter(Boolean)
        : String(payload.service_ids || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      updated.service_ids = updIds.join(',');
      if (payload.services_summary !== undefined && String(payload.services_summary).trim()) {
        updated.services_summary = String(payload.services_summary).trim();
      } else if (updIds.length) {
        var srvRows = readSheetObjects_(ss.getSheetByName('Servicios'));
        var srvTitleMap = {};
        srvRows.forEach(function (s) { srvTitleMap[String(s.id)] = s.title; });
        var builtTitles = updIds.map(function (sid) { return srvTitleMap[sid]; }).filter(Boolean);
        if (builtTitles.length) updated.services_summary = builtTitles.join(' + ');
      }
    } else if (payload.services_summary !== undefined && String(payload.services_summary).trim()) {
      updated.services_summary = String(payload.services_summary).trim();
    }

    // Preservar strings en fecha/hora/teléfono al actualizar
    updated.phone = "'" + normalizePhone_(updated.phone);
    updated.date = "'" + normDate_(updated.date);
    var stClean = String(updated.start_time || '').replace(/^'/, '').trim().toUpperCase();
    var etClean = String(updated.end_time || '').replace(/^'/, '').trim().toUpperCase();
    updated.start_time = stClean === 'CONSULTAR' ? "'CONSULTAR" : ("'" + normTime_(stClean));
    updated.end_time = etClean === 'CONSULTAR' ? "'CONSULTAR" : ("'" + normTime_(etClean));

    updateRowByObject_(citaSheet, found.rowIndex, found.headers, updated);

    // Registro sin duplicados en Eventos_Ads y actualización de ventas en Servicios
    if (updated.status === 'Confirmada' && prevStatus !== 'Confirmada') {
      recordAdEventOnce_(ss, updated, 'Schedule');
    }
    if (updated.status === 'Completada' && prevStatus !== 'Completada') {
      recordAdEventOnce_(ss, updated, 'Purchase');
      incrementServiceSales_(ss, updated);
    }

    return { ok: true, booking_id: bookingId, status: updated.status };
  } finally {
    lock.releaseLock();
  }
}

function handleAdminSaveService_(payload) {
  var srv = payload.service || payload;
  var title = String(srv.title || '').trim();
  if (!title) throw new Error('VALIDATION_ERROR: El título del servicio es obligatorio');

  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Servicios');
  var id = String(srv.id || '').trim();

  var existing = id ? findRowByKey_(sheet, 'id', id) : null;
  if (!id) {
    id = 'srv_' + Utilities.getUuid().slice(0, 8);
  }

  var rowObj = {
    id: id,
    title: title,
    description: String(srv.description || '').trim(),
    price: Math.max(0, toNumber_(srv.price, 0)),
    duration_min: Math.max(0, toNumber_(srv.duration_min, 60)),
    availability: String(srv.availability || 'in stock').trim(),
    condition: String(srv.condition || 'new').trim(),
    link: String(srv.link || '').trim(),
    image_link: String(srv.image_link || '').trim(),
    brand: 'Chocho',
    custom_label_0: String(srv.custom_label_0 || 'General').trim(),
    sales_count: existing ? toNumber_(existing.obj.sales_count, 0) : toNumber_(srv.sales_count, 0),
    revenue_total: existing ? toNumber_(existing.obj.revenue_total, 0) : toNumber_(srv.revenue_total, 0)
  };

  if (existing) {
    updateRowByObject_(sheet, existing.rowIndex, existing.headers, rowObj);
  } else {
    appendObjectRow_(sheet, rowObj);
  }

  return { ok: true, service: rowObj };
}

function handleAdminDeleteService_(payload) {
  var id = String(payload.id || '').trim();
  if (!id) throw new Error('VALIDATION_ERROR: id de servicio requerido');
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Servicios');
  var found = findRowByKey_(sheet, 'id', id);
  if (!found) throw new Error('NOT_FOUND: Servicio no encontrado');

  if (payload.hardDelete) {
    sheet.deleteRow(found.rowIndex);
  } else {
    var updated = Object.assign({}, found.obj, { availability: 'discontinued' });
    updateRowByObject_(sheet, found.rowIndex, found.headers, updated);
  }
  return { ok: true, id: id };
}

function handleAdminUploadImage_(payload) {
  var base64 = String(payload.base64 || '');
  if (!base64) throw new Error('VALIDATION_ERROR: Imagen base64 requerida');
  var commaIdx = base64.indexOf(',');
  if (commaIdx !== -1) base64 = base64.slice(commaIdx + 1);

  var mimeType = String(payload.mimeType || 'image/jpeg');
  var ext = mimeType.indexOf('png') !== -1 ? 'png' : (mimeType.indexOf('webp') !== -1 ? 'webp' : 'jpg');
  var rawName = String(payload.filename || ('chocho_srv_' + Date.now() + '.' + ext)).replace(/[^a-zA-Z0-9._-]/g, '_');

  var bytes = Utilities.base64Decode(base64);
  var blob = Utilities.newBlob(bytes, mimeType, rawName);
  var folder = getServiciosFolder_();
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  var fileId = file.getId();
  var imageLink = 'https://lh3.googleusercontent.com/d/' + fileId;

  return {
    ok: true,
    file_id: fileId,
    image_link: imageLink
  };
}

function handleAdminSaveAvailability_(payload) {
  var item = payload.item || payload;
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Disponibilidad');
  var id = String(item.id || '').trim();
  var existing = id ? findRowByKey_(sheet, 'id', id) : null;
  if (!id) id = 'avail_' + Utilities.getUuid().slice(0, 8);

  var rowObj = {
    id: id,
    type: String(item.type || 'BLOCK').trim(),
    specialist: String(item.specialist || 'ALL').trim(),
    day_of_week: String(item.day_of_week || '').trim(),
    date: item.date ? ("'" + normDate_(item.date)) : '',
    start_time: item.start_time ? ("'" + normTime_(item.start_time)) : '',
    end_time: item.end_time ? ("'" + normTime_(item.end_time)) : '',
    lunch_start: item.lunch_start ? ("'" + normTime_(item.lunch_start)) : '',
    lunch_end: item.lunch_end ? ("'" + normTime_(item.lunch_end)) : '',
    buffer_min: toNumber_(item.buffer_min, 15),
    active: item.active === false || String(item.active).toUpperCase() === 'FALSE' ? 'FALSE' : 'TRUE',
    notes: String(item.notes || '').trim()
  };

  if (existing) {
    updateRowByObject_(sheet, existing.rowIndex, existing.headers, rowObj);
  } else {
    appendObjectRow_(sheet, rowObj);
  }
  return { ok: true, id: id };
}

function handleAdminDeleteAvailability_(payload) {
  var id = String(payload.id || '').trim();
  if (!id) throw new Error('VALIDATION_ERROR: id requerido');
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Disponibilidad');
  var found = findRowByKey_(sheet, 'id', id);
  if (!found) throw new Error('NOT_FOUND: Registro no encontrado');
  sheet.deleteRow(found.rowIndex);
  return { ok: true, id: id };
}

function handleAdminSaveAdSpend_(payload) {
  var item = payload.spend || payload;
  var amount = Math.max(0, toNumber_(item.amount_spent, 0));
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Gasto_Ads');
  var id = String(item.id || '').trim();
  var existing = id ? findRowByKey_(sheet, 'id', id) : null;
  if (!id) id = 'ads_' + Utilities.getUuid().slice(0, 8);

  var rowObj = {
    id: id,
    period_start: item.period_start ? ("'" + normDate_(item.period_start)) : '',
    period_end: item.period_end ? ("'" + normDate_(item.period_end)) : '',
    utm_campaign: String(item.utm_campaign || '').trim(),
    amount_spent: amount,
    currency: String(item.currency || 'NIO').trim(),
    platform: String(item.platform || 'Meta Ads').trim(),
    notes: String(item.notes || '').trim()
  };

  if (existing) {
    updateRowByObject_(sheet, existing.rowIndex, existing.headers, rowObj);
  } else {
    appendObjectRow_(sheet, rowObj);
  }
  return { ok: true, id: id };
}

function handleAdminSaveConfig_(payload) {
  var props = PropertiesService.getScriptProperties();
  if (payload.payment_info !== undefined) {
    props.setProperty('PAYMENT_INFO', JSON.stringify(payload.payment_info));
  }
  if (payload.whatsapp !== undefined && String(payload.whatsapp).trim()) {
    props.setProperty('WHATSAPP_SALON', normalizePhone_(payload.whatsapp));
  }
  if (payload.pixel_id !== undefined) {
    props.setProperty('META_PIXEL_ID', String(payload.pixel_id).trim());
  }
  return { ok: true, config: getPublicConfig_() };
}

// ============================================================================
// EXPORTS CSV (META DPA FEED + EVENTOS_ADS)
// ============================================================================

function handleDpaFeedCsv_() {
  var ss = getSpreadsheet_();
  var rows = readSheetObjects_(ss.getSheetByName('Servicios'));
  var cols = ['id', 'title', 'description', 'availability', 'condition', 'price', 'link', 'image_link', 'brand', 'custom_label_0'];
  var lines = [cols.join(',')];

  rows.forEach(function (s) {
    if (String(s.availability || '').toLowerCase() === 'discontinued') return;
    var p = toNumber_(s.price, 0);
    var priceFormatted = (p > 0 ? p.toFixed(2) : '0.00') + ' NIO';
    var vals = [
      s.id,
      s.title,
      s.description,
      s.availability || 'in stock',
      s.condition || 'new',
      priceFormatted,
      s.link || 'https://chocho-ni.github.io/',
      s.image_link || 'https://chocho-ni.github.io/assets/brand/chocho-logo-positivo.png',
      s.brand || 'Chocho',
      s.custom_label_0 || 'Uñas'
    ];
    lines.push(vals.map(csvEscape_).join(','));
  });

  return ContentService.createTextOutput(lines.join('\n')).setMimeType(ContentService.MimeType.CSV);
}

function handleExportAdsCsv_() {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName('Eventos_Ads');
  var data = sheet.getDataRange().getValues();
  var lines = data.map(function (row) {
    return row.map(function (cell) {
      if (cell instanceof Date) return csvEscape_(cell.toISOString());
      return csvEscape_(cell);
    }).join(',');
  });
  return ContentService.createTextOutput(lines.join('\n')).setMimeType(ContentService.MimeType.CSV);
}

// ============================================================================
// MOTOR DE DISPONIBILIDAD Y MÉTRICAS
// ============================================================================

function getBufferMin_(availRows) {
  for (var i = 0; i < availRows.length; i++) {
    if (availRows[i].type === 'CONFIG' && toBool_(availRows[i].active)) {
      return Math.max(0, toNumber_(availRows[i].buffer_min, 15));
    }
  }
  return 15;
}

function computeAvailableSlots_(dateStr, specialistPref, durationMin, bufferMin, availRows, bookings, enforceLead) {
  var parts = dateStr.split('-');
  var dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
  var jsDay = dt.getDay(); // 0=Sun..6=Sat
  var isoDay = String(jsDay === 0 ? 7 : jsDay);

  var nowStr = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var nowMin = timeToMin_(Utilities.formatDate(new Date(), TZ, 'HH:mm'));
  var isToday = (dateStr === nowStr);

  // No permitir fechas pasadas en vista pública
  if (enforceLead && dateStr < nowStr) {
    return { slots: [] };
  }

  var targetSpecs = (specialistPref === 'Cualquiera' || !specialistPref)
    ? SPECIALISTS.slice()
    : [specialistPref];

  var slotMap = {}; // timeStr -> [specialist]

  targetSpecs.forEach(function (spec) {
    var sched = findScheduleForDay_(availRows, spec, isoDay);
    if (!sched) return;

    var workStart = timeToMin_(normTime_(sched.start_time));
    var workEnd = timeToMin_(normTime_(sched.end_time));
    if (workEnd <= workStart) return;

    var blockedIntervals = [];

    // Almuerzo
    var ls = normTime_(sched.lunch_start);
    var le = normTime_(sched.lunch_end);
    if (ls && le && timeToMin_(le) > timeToMin_(ls)) {
      blockedIntervals.push([timeToMin_(ls), timeToMin_(le)]);
    }

    // Bloqueos puntuales de la fecha
    for (var i = 0; i < availRows.length; i++) {
      var r = availRows[i];
      if (r.type !== 'BLOCK' || !toBool_(r.active)) continue;
      if (normDate_(r.date) !== dateStr) continue;
      if (r.specialist !== 'ALL' && r.specialist !== spec) continue;

      var bs = normTime_(r.start_time);
      var be = normTime_(r.end_time);
      if (!bs || !be) {
        // Día completo bloqueado
        return;
      }
      blockedIntervals.push([timeToMin_(bs), timeToMin_(be)]);
    }

    // Citas activas existentes (incluyendo buffer posterior)
    for (var j = 0; j < bookings.length; j++) {
      var b = bookings[j];
      if (INACTIVE_BOOKING_STATUSES[String(b.status || '')]) continue;
      if (normDate_(b.date) !== dateStr) continue;
      if (String(b.specialist || '') !== spec) continue;

      var cs = timeToMin_(normTime_(b.start_time));
      var ce = timeToMin_(normTime_(b.end_time));
      if (ce > cs) {
        blockedIntervals.push([cs, ce + bufferMin]);
      }
    }

    for (var t = workStart; t + durationMin <= workEnd; t += SLOT_STEP_MIN) {
      if (enforceLead && isToday && t < nowMin + SAME_DAY_LEAD_MIN) continue;

      var candStart = t;
      var candEndWithBuffer = t + durationMin + bufferMin;
      var candEndPure = t + durationMin;

      var conflict = false;
      for (var k = 0; k < blockedIntervals.length; k++) {
        var iv = blockedIntervals[k];
        // La cita (con su buffer) no debe invadir una cita previa ni un bloqueo,
        // pero permitimos que el buffer posterior termine ligeramente después de la hora de cierre si el servicio termina <= workEnd.
        if (candStart < iv[1] && candEndWithBuffer > iv[0]) {
          // Si iv es una cita existente (ya incluye su buffer) o bloqueo/almuerzo:
          // Nota: contra almuerzo/bloqueo basta candEndPure > iv[0]
          conflict = true;
          break;
        }
      }
      if (!conflict) {
        var tStr = minToTime_(candStart);
        if (!slotMap[tStr]) slotMap[tStr] = [];
        slotMap[tStr].push(spec);
      }
    }
  });

  var times = Object.keys(slotMap).sort();
  var slots = times.map(function (tStr) {
    return { time: tStr, specialists: slotMap[tStr] };
  });

  return { slots: slots };
}

function findScheduleForDay_(availRows, spec, isoDay) {
  for (var i = 0; i < availRows.length; i++) {
    var r = availRows[i];
    if (r.type !== 'BASE_SCHEDULE' || !toBool_(r.active)) continue;
    if (r.specialist !== spec) continue;
    var days = String(r.day_of_week || '').split(',').map(function (d) { return d.trim(); });
    if (days.indexOf(isoDay) !== -1 || days.indexOf('ALL') !== -1) {
      return r;
    }
  }
  return null;
}

function pickBalancedSpecialist_(availableSpecs, existingBookings, dateStr) {
  if (availableSpecs.length === 1) return availableSpecs[0];
  var counts = {};
  availableSpecs.forEach(function (s) { counts[s] = 0; });
  existingBookings.forEach(function (b) {
    if (INACTIVE_BOOKING_STATUSES[String(b.status || '')]) return;
    if (normDate_(b.date) !== dateStr) return;
    if (counts[b.specialist] !== undefined) counts[b.specialist]++;
  });
  var best = availableSpecs[0];
  availableSpecs.forEach(function (s) {
    if (counts[s] < counts[best]) best = s;
  });
  return best;
}

function recordAdEventOnce_(ss, booking, eventName) {
  var sheet = ss.getSheetByName('Eventos_Ads');
  var existing = readSheetObjects_(sheet);
  for (var i = 0; i < existing.length; i++) {
    if (String(existing[i].booking_id) === String(booking.booking_id) &&
        String(existing[i].event_name) === eventName) {
      return; // Sin duplicados
    }
  }
  appendObjectRow_(sheet, {
    event_id: String(booking.event_id || ('evt_' + booking.booking_id + '_' + eventName)),
    created_at: new Date().toISOString(),
    event_name: eventName,
    booking_id: booking.booking_id,
    value: toNumber_(booking.subtotal, 0),
    currency: 'NIO',
    utm_source: booking.utm_source || '',
    utm_medium: booking.utm_medium || '',
    utm_campaign: booking.utm_campaign || '',
    utm_content: booking.utm_content || '',
    utm_term: booking.utm_term || '',
    fbclid: booking.fbclid || '',
    phone: "'" + normalizePhone_(booking.phone),
    status: booking.status
  });
}

function incrementServiceSales_(ss, booking) {
  var ids = String(booking.service_ids || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  if (!ids.length) return;
  var srvSheet = ss.getSheetByName('Servicios');
  var data = srvSheet.getDataRange().getValues();
  if (data.length < 2) return;

  var headers = data[0].map(String);
  var idCol = headers.indexOf('id');
  var priceCol = headers.indexOf('price');
  var countCol = headers.indexOf('sales_count');
  var revCol = headers.indexOf('revenue_total');
  if (idCol === -1 || countCol === -1 || revCol === -1) return;

  var subtotal = toNumber_(booking.subtotal, 0);
  var rowMap = {};
  var sumKnownPrices = 0;

  for (var r = 1; r < data.length; r++) {
    var rowId = String(data[r][idCol]);
    if (ids.indexOf(rowId) !== -1) {
      rowMap[rowId] = r + 1;
      sumKnownPrices += Math.max(0, toNumber_(data[r][priceCol], 0));
    }
  }

  ids.forEach(function (id) {
    var rowIdx = rowMap[id];
    if (!rowIdx) return;
    var rowVals = data[rowIdx - 1];
    var currCount = toNumber_(rowVals[countCol], 0);
    var currRev = toNumber_(rowVals[revCol], 0);
    var srvPrice = Math.max(0, toNumber_(rowVals[priceCol], 0));
    var share = (sumKnownPrices > 0 && subtotal > 0)
      ? round2_(subtotal * (srvPrice / sumKnownPrices))
      : round2_(subtotal / ids.length);

    srvSheet.getRange(rowIdx, countCol + 1).setValue(currCount + 1);
    srvSheet.getRange(rowIdx, revCol + 1).setValue(round2_(currRev + share));
    // Actualizar cache en memoria por si hay ids repetidos
    rowVals[countCol] = currCount + 1;
    rowVals[revCol] = round2_(currRev + share);
  });
}

// ============================================================================
// UTILIDADES DE HOJA Y FORMATO
// ============================================================================

function readSheetObjects_(sheet) {
  if (!sheet) return [];
  // Usar getDisplayValues() evita desplazamientos de zona horaria LMT de 1899 en celdas de hora/fecha
  var values = sheet.getDataRange().getDisplayValues();
  if (values.length < 2) return [];
  var headers = values[0].map(function (h) { return String(h).trim(); });
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var empty = true;
    for (var c = 0; c < headers.length; c++) {
      if (row[c] !== '' && row[c] !== null && row[c] !== undefined) {
        empty = false;
        break;
      }
    }
    if (empty) continue;
    var obj = {};
    for (var c2 = 0; c2 < headers.length; c2++) {
      obj[headers[c2]] = row[c2];
    }
    out.push(obj);
  }
  return out;
}

function findRowByKey_(sheet, keyColName, keyVal) {
  var values = sheet.getDataRange().getDisplayValues();
  if (values.length < 2) return null;
  var headers = values[0].map(function (h) { return String(h).trim(); });
  var colIdx = headers.indexOf(keyColName);
  if (colIdx === -1) return null;

  for (var r = 1; r < values.length; r++) {
    if (String(values[r][colIdx]).trim() === String(keyVal).trim()) {
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        obj[headers[c]] = values[r][c];
      }
      return { rowIndex: r + 1, headers: headers, obj: obj };
    }
  }
  return null;
}

function appendObjectRow_(sheet, obj) {
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  var row = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
  sheet.appendRow(row);
}

function updateRowByObject_(sheet, rowIndex, headers, obj) {
  var row = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
  sheet.getRange(rowIndex, 1, 1, headers.length).setValues([row]);
}

function normalizeAdminOrigin_(raw) {
  var allowed = {
    'Admin_Meybol': true,
    'Admin_Bianca': true,
    'Admin_Mama': true,
    'Admin_Prima': true,
    'Shortcut': true
  };
  var clean = String(raw || '').trim();
  return allowed[clean] ? clean : 'Admin_Meybol';
}

function normalizePhone_(raw) {
  return String(raw || '').replace(/[^\d]/g, '');
}

function normDate_(val) {
  if (!val) return '';
  if (val instanceof Date) return Utilities.formatDate(val, TZ, 'yyyy-MM-dd');
  var s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  var dm = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dm) return dm[3] + '-' + ('0' + dm[2]).slice(-2) + '-' + ('0' + dm[1]).slice(-2);
  return s.slice(0, 10);
}

function normTime_(val) {
  if (!val && val !== 0) return '';
  if (val instanceof Date) return Utilities.formatDate(val, TZ, 'HH:mm');
  var s = String(val).trim().toUpperCase();
  var m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/);
  if (!m) return '';
  var hh = Number(m[1]);
  var mm = m[2];
  var ampm = m[3];
  if (ampm === 'PM' && hh < 12) hh += 12;
  if (ampm === 'AM' && hh === 12) hh = 0;
  return ('0' + hh).slice(-2) + ':' + mm;
}

function normIso_(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function timeToMin_(hhmm) {
  if (!hhmm) return 0;
  var p = String(hhmm).split(':');
  return Number(p[0]) * 60 + Number(p[1] || 0);
}

function minToTime_(mins) {
  var h = Math.floor(mins / 60);
  var m = mins % 60;
  return ('0' + h).slice(-2) + ':' + ('0' + m).slice(-2);
}

function toNumber_(val, fallback) {
  if (typeof val === 'number' && !isNaN(val)) return val;
  var cleaned = String(val === undefined || val === null ? '' : val).replace(/[^\d.-]/g, '');
  if (!cleaned) return fallback;
  var n = Number(cleaned);
  return isNaN(n) ? fallback : n;
}

function toBool_(val) {
  if (typeof val === 'boolean') return val;
  var s = String(val || '').trim().toUpperCase();
  return s === 'TRUE' || s === '1' || s === 'YES' || s === 'SI';
}

function round2_(n) {
  return Math.round(Number(n) * 100) / 100;
}

function generateBookingId_(now) {
  var stamp = Utilities.formatDate(now, TZ, 'yyMMdd');
  var rand = ('0000' + Math.floor(Math.random() * 10000)).slice(-4);
  return 'CH-' + stamp + '-' + rand;
}

function csvEscape_(val) {
  var s = String(val === undefined || val === null ? '' : val);
  if (/[",\n\r]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function jsonError_(err) {
  var msg = err && err.message ? err.message : String(err);
  var code = 'SERVER_ERROR';
  if (msg.indexOf('UNAUTHORIZED') === 0) code = 'UNAUTHORIZED';
  else if (msg.indexOf('CONFIG_ERROR') === 0) code = 'CONFIG_ERROR';
  else if (msg.indexOf('VALIDATION_ERROR') === 0) code = 'VALIDATION_ERROR';
  else if (msg.indexOf('NOT_FOUND') === 0) code = 'NOT_FOUND';
  return jsonOut_({ ok: false, error: code, message: msg });
}
