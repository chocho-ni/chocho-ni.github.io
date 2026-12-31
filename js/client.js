(function () {
  'use strict';

  var CFG = window.CHOCHO_CONFIG || {};
  var API_URL = CFG.API_URL;
  var PROFILE_KEY = 'chocho_client_v1';
  var UTM_KEY = 'chocho_utm_v1';

  var state = {
    services: [],
    selectedIds: [],
    activeCategory: 'Todos',
    specialist: 'Cualquiera',
    date: '',
    selectedSlot: '',
    slots: [],
    loadingSlots: false,
    config: {
      whatsapp: CFG.WHATSAPP_SALON || '505866611440',
      currency_symbol: CFG.CURRENCY_SYMBOL || 'C$',
      pixel_id: '',
      payment_info: null
    },
    utm: {}
  };

  // DOM refs
  var $categoryPills = document.getElementById('categoryPills');
  var $servicesGrid = document.getElementById('servicesGrid');
  var $selectedCountBadge = document.getElementById('selectedCountBadge');
  var $specialistGrid = document.getElementById('specialistGrid');
  var $quickDates = document.getElementById('quickDates');
  var $dateInput = document.getElementById('dateInput');
  var $slotsGrid = document.getElementById('slotsGrid');
  var $slotMeta = document.getElementById('slotMeta');
  var $bookingHint = document.getElementById('bookingHint');
  var $clientName = document.getElementById('clientName');
  var $clientPhone = document.getElementById('clientPhone');
  var $clientNotes = document.getElementById('clientNotes');
  var $savedProfileBadge = document.getElementById('savedProfileBadge');
  var $sumServices = document.getElementById('sumServices');
  var $sumDuration = document.getElementById('sumDuration');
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
  var $bookingSection = document.getElementById('bookingSection');
  var $catalogSection = document.getElementById('catalogSection');
  var $successPanel = document.getElementById('successPanel');
  var $successSummary = document.getElementById('successSummary');
  var $waConfirmBtn = document.getElementById('waConfirmBtn');
  var $newBookingBtn = document.getElementById('newBookingBtn');
  var $footerWaLink = document.getElementById('footerWaLink');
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
    var m = parts[1];
    var suffix = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return h12 + ':' + m + ' ' + suffix;
  }

  function toLocalYmd(dt) {
    var y = dt.getFullYear();
    var m = ('0' + (dt.getMonth() + 1)).slice(-2);
    var d = ('0' + dt.getDate()).slice(-2);
    return y + '-' + m + '-' + d;
  }

  function captureAttribution() {
    var params = new URLSearchParams(window.location.search);
    var keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'];
    var foundAny = false;
    var fresh = {};
    keys.forEach(function (k) {
      var val = params.get(k);
      if (val) {
        fresh[k] = val;
        foundAny = true;
      }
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
      n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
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
      if (p && (p.name || p.phone)) {
        $savedProfileBadge.style.display = 'inline-flex';
      }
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

  function renderServices() {
    var list = state.services.filter(function (s) {
      if (state.activeCategory === 'Todos') return true;
      return (s.custom_label_0 || 'General') === state.activeCategory;
    });

    if (!list.length) {
      $servicesGrid.innerHTML = '<div class="card" style="padding:20px;grid-column:1/-1;text-align:center;color:var(--ch-muted);">No hay servicios disponibles en esta categoría todavía.</div>';
      return;
    }

    $servicesGrid.innerHTML = list.map(function (s) {
      var isSel = state.selectedIds.indexOf(s.id) !== -1;
      var priceHtml = Number(s.price) > 0
        ? '<span class="srv-price num-tabular">' + escapeHtml(formatMoney(s.price)) + '</span>'
        : '<span class="badge badge-pink">Consultar</span>';
      var durText = Number(s.duration_min) > 0 ? s.duration_min + ' min' : 'Duración por confirmar';
      var mediaHtml = s.image_link
        ? '<img class="photo" src="' + escapeHtml(s.image_link) + '" alt="' + escapeHtml(s.title) + '" loading="lazy" />'
        : '<img class="placeholder-iso" src="./assets/brand/chocho-isotipo-positivo.png" alt="Chocho" />';

      return (
        '<article class="card srv-card ' + (isSel ? 'selected' : '') + '" data-id="' + escapeHtml(s.id) + '">' +
          '<div class="srv-media">' +
            mediaHtml +
            '<span class="srv-cat-tag">' + escapeHtml(s.custom_label_0 || 'Servicio') + '</span>' +
          '</div>' +
          '<div class="srv-body">' +
            '<div class="srv-title">' + escapeHtml(s.title) + '</div>' +
            '<p class="srv-desc">' + escapeHtml(s.description || '') + '</p>' +
            '<div style="display:flex;align-items:center;gap:6px;"><span class="badge badge-purple num-tabular">' + escapeHtml(durText) + '</span></div>' +
            '<div class="srv-footer">' +
              priceHtml +
              '<button type="button" class="srv-pick-btn">' + (isSel ? '✓ Elegido' : '+ Elegir') + '</button>' +
            '</div>' +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  function getSelectionStats() {
    var chosen = state.services.filter(function (s) {
      return state.selectedIds.indexOf(s.id) !== -1;
    });
    var duration = 0;
    var subtotal = 0;
    var hasUnpriced = false;
    var titles = [];
    chosen.forEach(function (s) {
      var d = Number(s.duration_min) || 0;
      duration += (d > 0 ? d : 60);
      var p = Number(s.price) || 0;
      if (p <= 0) hasUnpriced = true;
      subtotal += p;
      titles.push(s.title);
    });
    var advance = Math.round(subtotal * 0.5 * 100) / 100;
    var remaining = Math.round((subtotal - advance) * 100) / 100;
    return {
      chosen: chosen,
      duration: duration,
      subtotal: subtotal,
      advance: advance,
      remaining: remaining,
      hasUnpriced: hasUnpriced,
      titles: titles
    };
  }

  function updateSummaryUI() {
    var st = getSelectionStats();
    var count = st.chosen.length;
    $selectedCountBadge.textContent = count + (count === 1 ? ' seleccionado' : ' seleccionados');

    if (count > 0) {
      $stickyBar.classList.add('visible');
      $stickyTitle.textContent = count + (count === 1 ? ' servicio elegido' : ' servicios elegidos');
      $stickyMeta.textContent = st.duration + ' min · ' + (st.subtotal > 0 ? formatMoney(st.subtotal) : 'Consultar');
      $bookingHint.textContent = 'Duración total estimada: ' + st.duration + ' min. Elige tu horario libre abajo.';
    } else {
      $stickyBar.classList.remove('visible');
      $bookingHint.textContent = 'Selecciona al menos un servicio arriba para calcular duración y horario.';
    }

    $sumServices.textContent = st.titles.length ? st.titles.join(' + ') : 'Ninguno aún';
    $sumDuration.textContent = st.duration + ' min';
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
        return '<div style="margin-top:4px;"><strong>' + escapeHtml(acc.bank || 'Banco') + ':</strong> ' +
               escapeHtml(acc.number || '') + (acc.holder ? ' · ' + escapeHtml(acc.holder) : '') + '</div>';
      }).join('');
    } else if (paymentInfo.note) {
      $transferDetails.textContent = paymentInfo.note;
    }
  }

  function renderSlots() {
    if (state.loadingSlots) {
      $slotsGrid.innerHTML = '<div class="skeleton" style="height:42px;"></div><div class="skeleton" style="height:42px;"></div><div class="skeleton" style="height:42px;"></div><div class="skeleton" style="height:42px;"></div>';
      return;
    }

    if (!state.slots.length) {
      var isConsultSel = state.selectedSlot === 'CONSULTAR';
      $slotsGrid.innerHTML =
        '<div style="grid-column:1/-1;padding:12px;border-radius:12px;background:var(--ch-bg);border:1px solid var(--ch-border);font-size:13px;color:var(--ch-muted);text-align:center;">No hay horarios libres para esa fecha. Puedes elegir otra fecha o solicitar consulta de espacio especial:</div>' +
        '<button type="button" class="slot-btn consult-slot ' + (isConsultSel ? 'active' : '') + '" data-time="CONSULTAR">Consultar horario disponible (lista de espera / horario especial)</button>';
      return;
    }

    var buttons = state.slots.map(function (slot) {
      var active = slot.time === state.selectedSlot;
      return '<button type="button" class="slot-btn num-tabular ' + (active ? 'active' : '') + '" data-time="' + escapeHtml(slot.time) + '">' + escapeHtml(formatTime12(slot.time)) + '</button>';
    });
    var consultActive = state.selectedSlot === 'CONSULTAR';
    buttons.push('<button type="button" class="slot-btn consult-slot ' + (consultActive ? 'active' : '') + '" data-time="CONSULTAR">¿No te sirve ninguno? Consultar otro horario</button>');
    $slotsGrid.innerHTML = buttons.join('');
  }

  function fetchSlots() {
    if (!state.date) return;
    var st = getSelectionStats();
    var dur = st.duration > 0 ? st.duration : 60;
    state.loadingSlots = true;
    state.selectedSlot = '';
    updateSummaryUI();
    renderSlots();
    $slotMeta.textContent = '(' + dur + ' min)';

    var url = API_URL + '?action=slots&date=' + encodeURIComponent(state.date) +
              '&specialist=' + encodeURIComponent(state.specialist) +
              '&duration=' + encodeURIComponent(dur);

    fetch(url, { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        state.loadingSlots = false;
        if (!res || !res.ok) {
          state.slots = [];
          showToast((res && res.message) || 'No se pudieron cargar los horarios.');
        } else {
          state.slots = res.slots || [];
        }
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
        if (!res || !res.ok) {
          showToast('No se pudo cargar el catálogo.');
          return;
        }
        state.services = res.services || [];
        if (res.config) {
          state.config = res.config;
          if (res.config.whatsapp) {
            var waBase = 'https://wa.me/' + res.config.whatsapp;
            $footerWaLink.href = waBase;
            var $topWa = document.getElementById('topbarWaLink');
            var $heroWa = document.getElementById('heroWaLink');
            if ($topWa) $topWa.href = waBase;
            if ($heroWa) $heroWa.href = waBase + '?text=' + encodeURIComponent('Hola Chocho! Quiero consultar sobre sus servicios de uñas.');
          }
          renderTransferInfo(res.config.payment_info);
          if (res.config.pixel_id) {
            initMetaPixel(res.config.pixel_id);
          }
        }
        renderCategories();
        renderServices();
        updateSummaryUI();
        fetchSlots();
      })
      .catch(function () {
        $servicesGrid.innerHTML = '<div class="card" style="padding:20px;grid-column:1/-1;text-align:center;color:var(--ch-danger);">No se pudo conectar con la agenda. Recarga la página.</div>';
      });
  }

  function submitBooking() {
    var st = getSelectionStats();
    if (!st.chosen.length) {
      showToast('Elige al menos un servicio primero.');
      $catalogSection.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (!state.selectedSlot) {
      showToast('Elige una hora disponible.');
      return;
    }
    var name = $clientName.value.trim();
    var phone = $clientPhone.value.replace(/[^\d]/g, '');
    if (!name) {
      showToast('Escribe tu nombre para la reserva.');
      $clientName.focus();
      return;
    }
    if (phone.length < 7) {
      showToast('Escribe un número de WhatsApp válido.');
      $clientPhone.focus();
      return;
    }

    saveClientProfile(name, $clientPhone.value.trim());

    var eventId = 'evt_' + Date.now() + '_' + Math.floor(Math.random() * 9000 + 1000);
    var payload = {
      action: 'createBooking',
      customer_name: name,
      phone: phone,
      specialist: state.specialist,
      service_ids: state.selectedIds,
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
          if (res && res.error === 'SLOT_UNAVAILABLE') {
            fetchSlots();
          }
          return;
        }

        var b = res.booking;
        if (window.fbq) {
          window.fbq('track', 'Schedule', {
            value: Number(b.subtotal) || 0,
            currency: state.config.currency || 'NIO',
            content_ids: state.selectedIds
          }, { eventID: b.event_id });
        }

        showConfirmation(b);
      })
      .catch(function () {
        $submitBookingBtn.disabled = false;
        $submitBookingBtn.textContent = 'Reservar cita y enviar por WhatsApp';
        showToast('Error de red al reservar. Intenta de nuevo.');
      });
  }

  function showConfirmation(b) {
    $catalogSection.style.display = 'none';
    $bookingSection.style.display = 'none';
    $stickyBar.classList.remove('visible');
    $successPanel.classList.add('visible');

    var advText = Number(b.advance_required) > 0
      ? formatMoney(b.advance_required)
      : 'Por confirmar según servicio';
    var pubSpec = publicSpecialistLabel(b.specialist);
    var timeLabel = String(b.start_time || '').toUpperCase() === 'CONSULTAR'
      ? 'Horario a consultar'
      : (formatTime12(b.start_time) + ' - ' + formatTime12(b.end_time));

    $successSummary.innerHTML =
      '<div class="sum-row"><span>Código de cita</span><strong>' + escapeHtml(b.booking_id) + '</strong></div>' +
      '<div class="sum-row"><span>Clienta</span><strong>' + escapeHtml(b.customer_name) + '</strong></div>' +
      '<div class="sum-row"><span>Especialista</span><strong>' + escapeHtml(pubSpec) + '</strong></div>' +
      '<div class="sum-row"><span>Fecha y hora</span><strong class="num-tabular">' + escapeHtml(b.date + ' · ' + timeLabel) + '</strong></div>' +
      '<div class="sum-row"><span>Servicios</span><strong style="text-align:right;">' + escapeHtml(b.services_summary) + '</strong></div>' +
      '<div class="sum-row highlight"><span>Anticipo 50%</span><span>' + escapeHtml(advText) + '</span></div>';

    var waNum = state.config.whatsapp || '505866611440';
    var msg = [
      'Hola Chocho! Quiero confirmar mi cita:',
      '• Código: ' + b.booking_id,
      '• Nombre: ' + b.customer_name,
      '• Servicios: ' + b.services_summary,
      '• Manicurista: ' + pubSpec,
      '• Fecha y hora: ' + b.date + ' (' + timeLabel + ')',
      '• Anticipo (50%): ' + advText,
      (b.addons_summary ? '• Nota: ' + b.addons_summary : ''),
      (String(b.start_time || '').toUpperCase() === 'CONSULTAR'
        ? 'Consulto si tienen algún espacio disponible para esta fecha.'
        : 'Te escribo para enviarte el comprobante de transferencia.')
    ].filter(Boolean).join('\n');

    $waConfirmBtn.href = 'https://wa.me/' + waNum + '?text=' + encodeURIComponent(msg);
    $successPanel.scrollIntoView({ behavior: 'smooth' });
  }

  // Event listeners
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

  $stickyGoBtn.addEventListener('click', function () {
    $bookingSection.scrollIntoView({ behavior: 'smooth' });
  });

  $submitBookingBtn.addEventListener('click', submitBooking);

  $newBookingBtn.addEventListener('click', function () {
    state.selectedIds = [];
    state.selectedSlot = '';
    $successPanel.classList.remove('visible');
    $catalogSection.style.display = '';
    $bookingSection.style.display = '';
    renderServices();
    updateSummaryUI();
    fetchSlots();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Boot
  captureAttribution();
  loadClientProfile();
  initDates();
  loadPublicInit();
})();
