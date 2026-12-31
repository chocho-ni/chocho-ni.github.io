(function () {
  'use strict';

  var CFG = window.CHOCHO_CONFIG || {};
  var API_URL = CFG.API_URL;
  var PROFILE_KEY = 'chocho_client_v1';
  var UTM_KEY = 'chocho_utm_v1';

  var state = {
    step: 1,
    services: [],
    selectedIds: [],
    activeCategory: 'Todos',
    isCouple: false,
    partnerServiceId: 'SAME',
    specialist: 'Cualquiera',
    date: '',
    selectedSlot: '',
    slots: [],
    loadingSlots: false,
    config: {
      whatsapp: CFG.WHATSAPP_SALON || '50586661440',
      currency_symbol: CFG.CURRENCY_SYMBOL || 'C$',
      pixel_id: '',
      payment_info: null
    },
    utm: {}
  };

  var $stepper = document.getElementById('stepper');
  var $stepCatalog = document.getElementById('stepCatalog');
  var $stepCheckout = document.getElementById('stepCheckout');
  var $successPanel = document.getElementById('successPanel');
  var $categoryPills = document.getElementById('categoryPills');
  var $servicesGrid = document.getElementById('servicesGrid');
  var $selectedCountBadge = document.getElementById('selectedCountBadge');
  var $bagSummaryTitle = document.getElementById('bagSummaryTitle');
  var $backToCatalogBtn = document.getElementById('backToCatalogBtn');
  var $coupleToggle = document.getElementById('coupleToggle');
  var $couplePanel = document.getElementById('couplePanel');
  var $partnerName = document.getElementById('partnerName');
  var $partnerServiceSelect = document.getElementById('partnerServiceSelect');
  var $specialistField = document.getElementById('specialistField');
  var $specialistGrid = document.getElementById('specialistGrid');
  var $quickDates = document.getElementById('quickDates');
  var $dateInput = document.getElementById('dateInput');
  var $slotsGrid = document.getElementById('slotsGrid');
  var $slotMeta = document.getElementById('slotMeta');
  var $clientName = document.getElementById('clientName');
  var $clientPhone = document.getElementById('clientPhone');
  var $clientNotes = document.getElementById('clientNotes');
  var $savedProfileBadge = document.getElementById('savedProfileBadge');
  var $sumServices = document.getElementById('sumServices');
  var $sumDateTime = document.getElementById('sumDateTime');
  var $sumSubtotal = document.getElementById('sumSubtotal');
  var $sumAdvance = document.getElementById('sumAdvance');
  var $sumRemaining = document.getElementById('sumRemaining');
  var $transferDetails = document.getElementById('transferDetails');
  var $submitBookingBtn = document.getElementById('submitBookingBtn');
  var $stickyBar = document.getElementById('stickyBar');
  var $stickyTitle = document.getElementById('stickyTitle');
  var $stickyMeta = document.getElementById('stickyMeta');
  var $stickyGoBtn = document.getElementById('stickyGoBtn');
  var $successSummary = document.getElementById('successSummary');
  var $waConfirmBtn = document.getElementById('waConfirmBtn');
  var $newBookingBtn = document.getElementById('newBookingBtn');
  var $footerWaLink = document.getElementById('footerWaLink');
  var $topbarWaLink = document.getElementById('topbarWaLink');
  var $toast = document.getElementById('toast');

  function showToast(msg) {
    $toast.textContent = msg;
    $toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () {
      $toast.classList.remove('show');
    }, 3200);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(amount) {
    var sym = state.config.currency_symbol || 'C$';
    var n = Number(amount) || 0;
    return sym + ' ' + n.toLocaleString('es-NI', { maximumFractionDigits: 2 });
  }

  function publicSpecialistLabel(raw) {
    if (raw === 'Meybol') return 'Manicurista 1';
    if (raw === 'Bianca') return 'Manicurista 2';
    if (raw === 'Por asignar') return 'Por confirmar';
    return raw || 'Manicurista';
  }

  function formatTime12(hhmm) {
    if (String(hhmm || '').toUpperCase() === 'CONSULTAR') return 'A consultar';
    if (!hhmm || hhmm.indexOf(':') === -1) return hhmm || '';
    var parts = hhmm.split(':');
    var h = Number(parts[0]);
    var suffix = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12 || 12;
    return h12 + ':' + parts[1] + ' ' + suffix;
  }

  function toLocalYmd(dt) {
    return dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2) + '-' + ('0' + dt.getDate()).slice(-2);
  }

  function setStep(n) {
    state.step = n;
    $stepCatalog.style.display = n === 1 ? '' : 'none';
    $stepCheckout.style.display = n === 2 ? 'flex' : 'none';
    $successPanel.classList.toggle('visible', n === 3);

    Array.prototype.forEach.call($stepper.querySelectorAll('.step-tab'), function (tab) {
      var s = Number(tab.getAttribute('data-step'));
      tab.classList.toggle('active', s === n);
      tab.classList.toggle('done', s < n);
    });

    updateSummaryUI();
    if (n === 2) fetchSlots();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function captureAttribution() {
    var params = new URLSearchParams(window.location.search);
    var keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'];
    var foundAny = false;
    var fresh = {};
    keys.forEach(function (k) {
      var val = params.get(k);
      if (val) { fresh[k] = val; foundAny = true; }
    });
    if (foundAny) {
      fresh._savedAt = Date.now();
      try { localStorage.setItem(UTM_KEY, JSON.stringify(fresh)); } catch (_) {}
      state.utm = fresh;
      return;
    }
    try {
      var raw = localStorage.getItem(UTM_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed._savedAt && (Date.now() - parsed._savedAt) < 7 * 86400000) {
          state.utm = parsed;
        }
      }
    } catch (_) {}
  }

  function initMetaPixel(pixelId) {
    if (!pixelId || window.fbq) return;
    (function (f, b, e, v, n, t, s) {
      if (f.fbq) return;
      n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n;
      n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = true; t.src = v;
      s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', pixelId);
    window.fbq('track', 'PageView');
  }

  function loadClientProfile() {
    try {
      var raw = localStorage.getItem(PROFILE_KEY);
      if (!raw) return;
      var p = JSON.parse(raw);
      if (p && p.name) $clientName.value = p.name;
      if (p && p.phone) $clientPhone.value = p.phone;
      if (p && (p.name || p.phone)) $savedProfileBadge.style.display = 'inline-flex';
    } catch (_) {}
  }

  function saveClientProfile(name, phone) {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify({ name: name, phone: phone }));
      $savedProfileBadge.style.display = 'inline-flex';
    } catch (_) {}
  }

  function initDates() {
    var today = new Date();
    var todayStr = toLocalYmd(today);
    $dateInput.min = todayStr;
    state.date = todayStr;
    $dateInput.value = todayStr;

    var dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    var monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    var html = '';
    for (var i = 0; i < 14; i++) {
      var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      var ymd = toLocalYmd(d);
      var dow = i === 0 ? 'Hoy' : (i === 1 ? 'Mañ' : dayNames[d.getDay()]);
      html += '<button type="button" class="date-card ' + (i === 0 ? 'active' : '') + '" data-date="' + ymd + '">' +
                '<span class="dc-dow">' + escapeHtml(dow) + '</span>' +
                '<span class="dc-day num-tabular">' + d.getDate() + '</span>' +
                '<span class="dc-mon">' + escapeHtml(monthNames[d.getMonth()]) + '</span>' +
              '</button>';
    }
    $quickDates.innerHTML = html;
  }

  function renderCategories() {
    var cats = ['Todos'];
    state.services.forEach(function (s) {
      var c = s.custom_label_0 || 'General';
      if (cats.indexOf(c) === -1) cats.push(c);
    });
    $categoryPills.innerHTML = cats.map(function (c) {
      return '<button type="button" class="pill ' + (c === state.activeCategory ? 'active' : '') + '" data-cat="' + escapeHtml(c) + '">' + escapeHtml(c) + '</button>';
    }).join('');
  }

  function populatePartnerServices() {
    var opts = ['<option value="SAME">Mismo servicio que elegí</option>'];
    state.services.forEach(function (s) {
      var priceTxt = Number(s.price) > 0 ? formatMoney(s.price) : 'Consultar';
      opts.push('<option value="' + escapeHtml(s.id) + '">' + escapeHtml(s.title) + ' (' + escapeHtml(priceTxt) + ')</option>');
    });
    $partnerServiceSelect.innerHTML = opts.join('');
  }

  function renderServices() {
    var list = state.services.filter(function (s) {
      if (state.activeCategory === 'Todos') return true;
      return (s.custom_label_0 || 'General') === state.activeCategory;
    });

    if (!list.length) {
      $servicesGrid.innerHTML = '<div class="card" style="padding:18px;grid-column:1/-1;text-align:center;color:var(--ch-muted);">No hay servicios en esta categoría todavía.</div>';
      return;
    }

    $servicesGrid.innerHTML = list.map(function (s) {
      var isSel = state.selectedIds.indexOf(s.id) !== -1;
      var priceHtml = Number(s.price) > 0
        ? '<span class="srv-price num-tabular">' + escapeHtml(formatMoney(s.price)) + '</span>'
        : '<span class="badge badge-pink">Consultar</span>';
      var durText = Number(s.duration_min) > 0 ? s.duration_min + ' min' : 'Por confirmar';
      var mediaHtml = s.image_link
        ? '<img class="photo" src="' + escapeHtml(s.image_link) + '" alt="' + escapeHtml(s.title) + '" loading="lazy" />'
        : '<img class="placeholder-iso" src="./assets/brand/chocho-isotipo-positivo.png" alt="Chocho" />';

      return (
        '<article class="card srv-card ' + (isSel ? 'selected' : '') + '" data-id="' + escapeHtml(s.id) + '">' +
          '<div class="srv-thumb">' + mediaHtml + '</div>' +
          '<div class="srv-info">' +
            '<div class="srv-title">' + escapeHtml(s.title) + '</div>' +
            '<p class="srv-desc">' + escapeHtml(s.description || '') + '</p>' +
            '<div class="srv-meta-row">' +
              '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
                priceHtml +
                '<span class="badge badge-purple num-tabular" style="font-size:11px;">' + escapeHtml(durText) + '</span>' +
              '</div>' +
              '<button type="button" class="srv-pick-btn">' + (isSel ? '✓ Listo' : '+ Elegir') + '</button>' +
            '</div>' +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  function getSelectionStats() {
    var chosen = state.services.filter(function (s) { return state.selectedIds.indexOf(s.id) !== -1; });
    var duration1 = 0;
    var subtotal1 = 0;
    var hasUnpriced = false;
    var titles1 = [];
    chosen.forEach(function (s) {
      var d = Number(s.duration_min) || 0;
      duration1 += (d > 0 ? d : 60);
      var p = Number(s.price) || 0;
      if (p <= 0) hasUnpriced = true;
      subtotal1 += p;
      titles1.push(s.title);
    });

    var duration2 = 0;
    var subtotal2 = 0;
    var ids2 = [];
    var titles2 = [];
    if (state.isCouple && chosen.length) {
      if (state.partnerServiceId === 'SAME') {
        duration2 = duration1;
        subtotal2 = subtotal1;
        ids2 = state.selectedIds.slice();
        titles2 = titles1.slice();
      } else {
        var ps = state.services.find(function (x) { return x.id === state.partnerServiceId; });
        if (ps) {
          duration2 = Number(ps.duration_min) > 0 ? Number(ps.duration_min) : 60;
          subtotal2 = Number(ps.price) || 0;
          if (subtotal2 <= 0) hasUnpriced = true;
          ids2 = [ps.id];
          titles2 = [ps.title];
        }
      }
    }

    var totalSub = subtotal1 + subtotal2;
    var advance = Math.round(totalSub * 0.5 * 100) / 100;
    var remaining = Math.round((totalSub - advance) * 100) / 100;

    return {
      chosen: chosen,
      duration1: duration1,
      duration2: duration2,
      subtotal: totalSub,
      advance: advance,
      remaining: remaining,
      hasUnpriced: hasUnpriced,
      titles1: titles1,
      titles2: titles2,
      ids2: ids2
    };
  }

  function updateSummaryUI() {
    var st = getSelectionStats();
    var count = st.chosen.length;
    $selectedCountBadge.textContent = count + (count === 1 ? ' elegido' : ' elegidos');

    if (count > 0 && state.step === 1) {
      $stickyBar.classList.add('visible');
      $stickyTitle.textContent = count + (count === 1 ? ' servicio elegido' : ' servicios elegidos');
      $stickyMeta.textContent = st.duration1 + ' min · ' + (st.subtotal > 0 ? formatMoney(st.subtotal) : 'Consultar');
    } else {
      $stickyBar.classList.remove('visible');
    }

    var bagText = st.titles1.length ? st.titles1.join(' + ') : 'Ningún servicio elegido';
    $bagSummaryTitle.textContent = bagText + (st.duration1 ? ' (' + st.duration1 + ' min)' : '');

    $sumServices.textContent = state.isCouple
      ? ('P1: ' + bagText + ' | P2: ' + (st.titles2.join(' + ') || bagText))
      : bagText;

    $sumDateTime.textContent = state.selectedSlot
      ? (state.date + ' · ' + formatTime12(state.selectedSlot))
      : (state.date ? state.date + ' · elige hora' : 'Por elegir');

    if (st.subtotal > 0) {
      $sumSubtotal.textContent = formatMoney(st.subtotal) + (st.hasUnpriced ? ' + consultar' : '');
      $sumAdvance.textContent = formatMoney(st.advance);
      $sumRemaining.textContent = formatMoney(st.remaining);
    } else if (st.hasUnpriced && count > 0) {
      $sumSubtotal.textContent = 'A consultar';
      $sumAdvance.textContent = '50% al confirmar monto';
      $sumRemaining.textContent = '50% en salón';
    } else {
      $sumSubtotal.textContent = formatMoney(0);
      $sumAdvance.textContent = formatMoney(0);
      $sumRemaining.textContent = formatMoney(0);
    }
  }

  function renderTransferInfo(paymentInfo) {
    if (!paymentInfo) return;
    if (Array.isArray(paymentInfo.accounts) && paymentInfo.accounts.length) {
      $transferDetails.innerHTML = paymentInfo.accounts.map(function (acc) {
        return '<div style="margin-top:3px;"><strong>' + escapeHtml(acc.bank || 'Banco') + ':</strong> ' +
               escapeHtml(acc.number || '') + (acc.holder ? ' · ' + escapeHtml(acc.holder) : '') + '</div>';
      }).join('');
    } else if (paymentInfo.note) {
      $transferDetails.textContent = paymentInfo.note;
    }
  }

  function renderSlots() {
    if (state.loadingSlots) {
      $slotsGrid.innerHTML = '<div class="skeleton" style="height:40px;"></div><div class="skeleton" style="height:40px;"></div><div class="skeleton" style="height:40px;"></div>';
      return;
    }
    if (!state.slots.length) {
      var isConsultSel = state.selectedSlot === 'CONSULTAR';
      $slotsGrid.innerHTML =
        '<div style="grid-column:1/-1;padding:11px;border-radius:12px;background:var(--ch-bg);border:1px solid var(--ch-border);font-size:12.5px;color:var(--ch-muted);text-align:center;">Sin horarios libres disponibles para esa selección. Elige otra fecha o solicita consulta:</div>' +
        '<button type="button" class="slot-btn consult-slot ' + (isConsultSel ? 'active' : '') + '" data-time="CONSULTAR">Consultar horario disponible (lista de espera / horario especial)</button>';
      return;
    }
    var buttons = state.slots.map(function (slot) {
      var active = slot.time === state.selectedSlot;
      return '<button type="button" class="slot-btn num-tabular ' + (active ? 'active' : '') + '" data-time="' + escapeHtml(slot.time) + '">' + escapeHtml(formatTime12(slot.time)) + '</button>';
    });
    buttons.push('<button type="button" class="slot-btn consult-slot ' + (state.selectedSlot === 'CONSULTAR' ? 'active' : '') + '" data-time="CONSULTAR">¿No te sirve ninguno? Consultar otro horario</button>');
    $slotsGrid.innerHTML = buttons.join('');
  }

  function fetchSlots() {
    if (!state.date) return;
    var st = getSelectionStats();
    var dur1 = st.duration1 > 0 ? st.duration1 : 60;
    var dur2 = st.duration2 > 0 ? st.duration2 : dur1;
    state.loadingSlots = true;
    state.selectedSlot = '';
    updateSummaryUI();
    renderSlots();
    $slotMeta.textContent = state.isCouple ? '(2 personas juntas)' : ('(' + dur1 + ' min)');

    var url = API_URL + '?action=slots&date=' + encodeURIComponent(state.date) +
              '&specialist=' + encodeURIComponent(state.isCouple ? 'Cualquiera' : state.specialist) +
              '&duration=' + encodeURIComponent(dur1) +
              (state.isCouple ? ('&party=2&duration2=' + encodeURIComponent(dur2)) : '');

    fetch(url, { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        state.loadingSlots = false;
        state.slots = (res && res.ok) ? (res.slots || []) : [];
        if (!res || !res.ok) showToast((res && res.message) || 'No se pudieron cargar los horarios.');
        renderSlots();
      })
      .catch(function () {
        state.loadingSlots = false;
        state.slots = [];
        renderSlots();
        showToast('Error de conexión al consultar horarios.');
      });
  }

  function loadPublicInit() {
    fetch(API_URL + '?action=publicInit', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res || !res.ok) { showToast('No se pudo cargar el catálogo.'); return; }
        state.services = res.services || [];
        if (res.config) {
          state.config = res.config;
          if (res.config.whatsapp) {
            var waBase = 'https://wa.me/' + res.config.whatsapp;
            $footerWaLink.href = waBase;
            if ($topbarWaLink) $topbarWaLink.href = waBase;
          }
          renderTransferInfo(res.config.payment_info);
          if (res.config.pixel_id) initMetaPixel(res.config.pixel_id);
        }
        renderCategories();
        populatePartnerServices();
        renderServices();
        updateSummaryUI();
      })
      .catch(function () {
        $servicesGrid.innerHTML = '<div class="card" style="padding:18px;grid-column:1/-1;text-align:center;color:var(--ch-danger);">No se pudo conectar con la agenda. Recarga la página.</div>';
      });
  }

  function submitBooking() {
    var st = getSelectionStats();
    if (!st.chosen.length) { showToast('Elige al menos un servicio primero.'); setStep(1); return; }
    if (!state.selectedSlot) { showToast('Elige una hora disponible.'); return; }
    var name = $clientName.value.trim();
    var phone = $clientPhone.value.replace(/[^\d]/g, '');
    if (!name) { showToast('Escribe tu nombre para la reserva.'); $clientName.focus(); return; }
    if (phone.length < 7) { showToast('Escribe un número de WhatsApp válido.'); $clientPhone.focus(); return; }

    saveClientProfile(name, $clientPhone.value.trim());

    var eventId = 'evt_' + Date.now() + '_' + Math.floor(Math.random() * 9000 + 1000);
    var payload = {
      action: 'createBooking',
      customer_name: name,
      phone: phone,
      specialist: state.isCouple ? 'Cualquiera' : state.specialist,
      party: state.isCouple ? 2 : 1,
      partner_name: state.isCouple ? $partnerName.value.trim() : '',
      service_ids: state.selectedIds,
      service_ids_2: state.isCouple ? st.ids2 : [],
      addons_summary: $clientNotes.value.trim(),
      date: state.date,
      start_time: state.selectedSlot,
      utm_source: state.utm.utm_source || '',
      utm_medium: state.utm.utm_medium || '',
      utm_campaign: state.utm.utm_campaign || '',
      utm_content: state.utm.utm_content || '',
      utm_term: state.utm.utm_term || '',
      fbclid: state.utm.fbclid || '',
      event_id: eventId,
      notes: $clientNotes.value.trim()
    };

    $submitBookingBtn.disabled = true;
    $submitBookingBtn.textContent = 'Reservando espacio...';

    fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        $submitBookingBtn.disabled = false;
        $submitBookingBtn.textContent = 'Reservar cita y enviar por WhatsApp';
        if (!res || !res.ok) {
          showToast((res && res.message) || 'No se pudo completar la cita.');
          if (res && res.error === 'SLOT_UNAVAILABLE') fetchSlots();
          return;
        }
        var b = res.booking;
        if (window.fbq) {
          window.fbq('track', 'Schedule', {
            value: Number(res.party === 2 ? res.combined_subtotal : b.subtotal) || 0,
            currency: state.config.currency || 'NIO',
            content_ids: state.selectedIds
          }, { eventID: b.event_id });
        }
        showConfirmation(res);
      })
      .catch(function () {
        $submitBookingBtn.disabled = false;
        $submitBookingBtn.textContent = 'Reservar cita y enviar por WhatsApp';
        showToast('Error de red al reservar. Intenta de nuevo.');
      });
  }

  function showConfirmation(res) {
    var b = res.booking;
    var isCouple = res.party === 2 && res.partner_booking;
    var totalAdv = isCouple ? res.combined_advance : b.advance_required;
    var advText = Number(totalAdv) > 0 ? formatMoney(totalAdv) : 'Por confirmar según servicio';
    var timeLabel = String(b.start_time || '').toUpperCase() === 'CONSULTAR'
      ? 'Horario a consultar'
      : (formatTime12(b.start_time) + ' - ' + formatTime12(b.end_time));

    var rowsHtml =
      '<div class="sum-row"><span>Código</span><strong>' + escapeHtml(b.booking_id) + (isCouple ? ' / ' + escapeHtml(res.partner_booking.booking_id) : '') + '</strong></div>' +
      '<div class="sum-row"><span>Clienta</span><strong>' + escapeHtml(b.customer_name) + (isCouple ? ' + ' + escapeHtml(res.partner_booking.customer_name) : '') + '</strong></div>' +
      '<div class="sum-row"><span>Manicurista</span><strong>' + escapeHtml(isCouple ? 'Manicurista 1 + Manicurista 2 (simultáneo)' : publicSpecialistLabel(b.specialist)) + '</strong></div>' +
      '<div class="sum-row"><span>Fecha y hora</span><strong class="num-tabular">' + escapeHtml(b.date + ' · ' + timeLabel) + '</strong></div>' +
      '<div class="sum-row"><span>Servicios</span><strong style="text-align:right;">' + escapeHtml(isCouple ? (b.services_summary + ' + ' + res.partner_booking.services_summary) : b.services_summary) + '</strong></div>' +
      '<div class="sum-row highlight"><span>Anticipo 50%</span><span>' + escapeHtml(advText) + '</span></div>';

    $successSummary.innerHTML = rowsHtml;

    var waNum = state.config.whatsapp || '50586661440';
    var msg = [
      'Hola Chocho! Quiero confirmar ' + (isCouple ? 'nuestra cita en pareja (2 personas):' : 'mi cita:'),
      '• Código: ' + b.booking_id + (isCouple ? ' / ' + res.partner_booking.booking_id : ''),
      '• Nombre: ' + b.customer_name + (isCouple ? ' + ' + res.partner_booking.customer_name : ''),
      '• Servicios: ' + (isCouple ? (b.services_summary + ' + ' + res.partner_booking.services_summary) : b.services_summary),
      '• Manicurista: ' + (isCouple ? 'Manicurista 1 + Manicurista 2' : publicSpecialistLabel(b.specialist)),
      '• Fecha y hora: ' + b.date + ' (' + timeLabel + ')',
      '• Anticipo (50%): ' + advText,
      (b.addons_summary ? '• Nota: ' + b.addons_summary : ''),
      (String(b.start_time || '').toUpperCase() === 'CONSULTAR'
        ? 'Consulto si tienen algún espacio disponible para esta fecha.'
        : 'Te escribo para enviarte el comprobante de transferencia.')
    ].filter(Boolean).join('\n');

    $waConfirmBtn.href = 'https://wa.me/' + waNum + '?text=' + encodeURIComponent(msg);
    setStep(3);
  }

  // Events
  $stepper.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-step]');
    if (!btn || btn.disabled) return;
    var target = Number(btn.getAttribute('data-step'));
    if (target === 2 && !state.selectedIds.length) {
      showToast('Elige al menos un servicio primero.');
      return;
    }
    if (target <= 2) setStep(target);
  });

  $categoryPills.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-cat]');
    if (!btn) return;
    state.activeCategory = btn.getAttribute('data-cat');
    renderCategories();
    renderServices();
  });

  $servicesGrid.addEventListener('click', function (e) {
    var card = e.target.closest('[data-id]');
    if (!card) return;
    var id = card.getAttribute('data-id');
    var idx = state.selectedIds.indexOf(id);
    if (idx === -1) state.selectedIds.push(id);
    else state.selectedIds.splice(idx, 1);
    renderServices();
    updateSummaryUI();
  });

  $stickyGoBtn.addEventListener('click', function () { setStep(2); });
  $backToCatalogBtn.addEventListener('click', function () { setStep(1); });

  $coupleToggle.addEventListener('change', function () {
    state.isCouple = $coupleToggle.checked;
    $couplePanel.classList.toggle('open', state.isCouple);
    $specialistField.style.display = state.isCouple ? 'none' : '';
    updateSummaryUI();
    fetchSlots();
  });

  $partnerServiceSelect.addEventListener('change', function () {
    state.partnerServiceId = $partnerServiceSelect.value;
    updateSummaryUI();
    fetchSlots();
  });

  $specialistGrid.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-spec]');
    if (!btn) return;
    state.specialist = btn.getAttribute('data-spec');
    Array.prototype.forEach.call($specialistGrid.querySelectorAll('.spec-btn'), function (el) {
      el.classList.toggle('active', el === btn);
    });
    fetchSlots();
  });

  $quickDates.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-date]');
    if (!btn) return;
    state.date = btn.getAttribute('data-date');
    $dateInput.value = state.date;
    Array.prototype.forEach.call($quickDates.querySelectorAll('.date-card'), function (el) {
      el.classList.toggle('active', el === btn);
    });
    fetchSlots();
  });

  $dateInput.addEventListener('change', function () {
    if (!$dateInput.value) return;
    state.date = $dateInput.value;
    Array.prototype.forEach.call($quickDates.querySelectorAll('.date-card'), function (el) {
      el.classList.toggle('active', el.getAttribute('data-date') === state.date);
    });
    fetchSlots();
  });

  $slotsGrid.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-time]');
    if (!btn) return;
    state.selectedSlot = btn.getAttribute('data-time');
    renderSlots();
    updateSummaryUI();
  });

  $submitBookingBtn.addEventListener('click', submitBooking);

  $newBookingBtn.addEventListener('click', function () {
    state.selectedIds = [];
    state.selectedSlot = '';
    state.isCouple = false;
    $coupleToggle.checked = false;
    $couplePanel.classList.remove('open');
    $specialistField.style.display = '';
    renderServices();
    setStep(1);
  });

  captureAttribution();
  loadClientProfile();
  initDates();
  loadPublicInit();
})();
