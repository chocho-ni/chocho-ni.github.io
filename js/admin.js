(function () {
  'use strict';

  var CFG = window.CHOCHO_CONFIG || {};
  var API_URL = CFG.API_URL;
  var TOKEN_KEY = 'chocho_admin_token_v1';
  var ROLE_KEY = 'chocho_admin_role_v1';

  var state = {
    token: '',
    role: 'Admin_Mama',
    activeTab: 'tabAgenda',
    agendaFilter: 'today',
    specFilter: 'ALL',
    data: {
      config: {},
      services: [],
      bookings: [],
      availability: [],
      ad_events: [],
      ad_spend: []
    }
  };

  var $setupSection = document.getElementById('setupSection');
  var $appSection = document.getElementById('appSection');
  var $bottomNav = document.getElementById('bottomNav');
  var $syncNowBtn = document.getElementById('syncNowBtn');
  var $openConfigBtn = document.getElementById('openConfigBtn');
  var $roleSyncSub = document.getElementById('roleSyncSub');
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

  function money(v) {
    var sym = (state.data.config && state.data.config.currency_symbol) || 'C$';
    return sym + ' ' + (Number(v) || 0).toLocaleString('es-NI', { maximumFractionDigits: 2 });
  }

  function toYmd(offsetDays) {
    var d = new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function formatTime12(hhmm) {
    if (!hhmm || String(hhmm).toUpperCase() === 'CONSULTAR') return 'A consultar';
    var p = String(hhmm).split(':');
    if (p.length < 2) return hhmm;
    var h = Number(p[0]);
    var suf = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12 || 12;
    return h12 + ':' + p[1] + ' ' + suf;
  }

  function roleLabel(r) {
    if (r === 'Admin_Mama' || r === 'Admin_Meybol') return 'Meybol (M1)';
    if (r === 'Admin_Prima' || r === 'Admin_Bianca') return 'Bianca (M2)';
    return 'Shortcut';
  }

  function statusBadgeClass(st) {
    if (st === 'Confirmada' || st === 'Completada') return 'badge-success';
    if (st === 'Esperando anticipo 50%' || st === 'Nueva') return 'badge-warn';
    if (st === 'Liberada / Expirada' || st === 'Cancelada') return 'badge-danger';
    return 'badge-purple';
  }

  function apiGet(action) {
    var url = API_URL + '?action=' + encodeURIComponent(action) + '&token=' + encodeURIComponent(state.token);
    return fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); });
  }

  function apiPost(payload) {
    var body = Object.assign({ token: state.token }, payload);
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json(); });
  }

  function openModal(id) { document.getElementById(id).classList.add('open'); }
  function closeModal(id) { document.getElementById(id).classList.remove('open'); }

  function syncAll(showMsg) {
    $syncNowBtn.disabled = true;
    $syncNowBtn.textContent = 'Sincronizando...';
    return apiGet('adminSync')
      .then(function (res) {
        $syncNowBtn.disabled = false;
        $syncNowBtn.textContent = '↻ Sincronizar';
        if (!res || !res.ok) {
          if (res && (res.error === 'UNAUTHORIZED' || res.error === 'CONFIG_ERROR')) {
            showToast(res.message || 'Token inválido');
            showSetup();
          } else {
            showToast((res && res.message) || 'Error al sincronizar');
          }
          return false;
        }
        state.data = res;
        var t = new Date();
        $roleSyncSub.textContent = roleLabel(state.role) + ' · Sync ' + ('0' + t.getHours()).slice(-2) + ':' + ('0' + t.getMinutes()).slice(-2);
        renderAll();
        if (showMsg) showToast('Sincronizado con Google Sheets');
        return true;
      })
      .catch(function () {
        $syncNowBtn.disabled = false;
        $syncNowBtn.textContent = '↻ Sincronizar';
        showToast('Error de red al sincronizar');
        return false;
      });
  }

  function showSetup() {
    $setupSection.style.display = '';
    $appSection.style.display = 'none';
    $bottomNav.style.display = 'none';
    $syncNowBtn.style.display = 'none';
    $openConfigBtn.style.display = 'none';
    $roleSyncSub.textContent = 'Sin conectar';
  }

  function showApp() {
    $setupSection.style.display = 'none';
    $appSection.style.display = '';
    $bottomNav.style.display = 'grid';
    $syncNowBtn.style.display = '';
    $openConfigBtn.style.display = '';
  }

  function renderAll() {
    renderAgenda();
    renderServicesAdmin();
    renderScheduleTab();
    renderRoasTab();
  }

  // ---------------- TAB 1: AGENDA ----------------
  function renderAgenda() {
    var today = toYmd(0);
    var tomorrow = toYmd(1);
    var list = (state.data.bookings || []).slice();

    list = list.filter(function (b) {
      if (state.specFilter !== 'ALL' && b.specialist !== state.specFilter) return false;
      if (state.agendaFilter === 'today') return b.date === today;
      if (state.agendaFilter === 'tomorrow') return b.date === tomorrow;
      if (state.agendaFilter === 'upcoming') return b.date >= today && b.status !== 'Liberada / Expirada' && b.status !== 'Cancelada';
      if (state.agendaFilter === 'pending50') return b.status === 'Esperando anticipo 50%' || b.status === 'Nueva';
      if (state.agendaFilter === 'consultar') return String(b.start_time).toUpperCase() === 'CONSULTAR' || Number(b.subtotal) === 0;
      return true;
    });

    list.sort(function (a, b) {
      if (a.date !== b.date) return state.agendaFilter === 'all' ? (b.date > a.date ? 1 : -1) : (a.date > b.date ? 1 : -1);
      return String(a.start_time).localeCompare(String(b.start_time));
    });

    var $list = document.getElementById('bookingsList');
    if (!list.length) {
      $list.innerHTML = '<div class="card" style="padding:20px;text-align:center;color:var(--ch-muted);">No hay citas en este filtro.</div>';
      return;
    }

    $list.innerHTML = list.map(function (b) {
      var timeLabel = String(b.start_time).toUpperCase() === 'CONSULTAR'
        ? 'Horario a consultar'
        : formatTime12(b.start_time) + ' – ' + formatTime12(b.end_time);

      var waHref = b.phone ? ('https://wa.me/' + encodeURIComponent(b.phone)) : '#';
      var statusOpts = (CFG.STATUS_LIST || []).map(function (st) {
        return '<option value="' + escapeHtml(st) + '" ' + (st === b.status ? 'selected' : '') + '>' + escapeHtml(st) + '</option>';
      }).join('');

      var utmTag = b.utm_campaign ? (' · Meta: ' + escapeHtml(b.utm_campaign)) : '';

      return (
        '<article class="card booking-card" data-bk-id="' + escapeHtml(b.booking_id) + '">' +
          '<div class="booking-head">' +
            '<div>' +
              '<div class="num-tabular" style="font-weight:700;font-size:15px;color:var(--ch-primary);">' + escapeHtml(b.date) + ' · ' + escapeHtml(timeLabel) + '</div>' +
              '<div style="font-weight:700;font-size:16px;margin-top:2px;">' + escapeHtml(b.customer_name) + '</div>' +
              '<div style="font-size:12.5px;color:var(--ch-muted);">' +
                '<a href="' + waHref + '" target="_blank" rel="noopener" style="color:var(--ch-primary);font-weight:600;text-decoration:none;">WhatsApp: ' + escapeHtml(b.phone) + '</a>' +
                ' · ' + escapeHtml(b.specialist) + ' · <span class="num-tabular">' + escapeHtml(b.booking_id) + '</span>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">' +
              '<span class="badge ' + statusBadgeClass(b.status) + '">' + escapeHtml(b.status) + '</span>' +
              '<span style="font-size:11px;color:var(--ch-muted);">' + escapeHtml(b.origen) + utmTag + '</span>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:13.5px;"><strong>Servicios:</strong> ' + escapeHtml(b.services_summary) + ' <span class="num-tabular" style="color:var(--ch-muted);">(' + b.total_duration_min + ' min)</span></div>' +
          (b.addons_summary ? '<div style="font-size:12.5px;color:var(--ch-muted);"><strong>Adicional/Ref:</strong> ' + escapeHtml(b.addons_summary) + '</div>' : '') +
          (b.notes ? '<div style="font-size:12.5px;color:var(--ch-muted);"><strong>Nota:</strong> ' + escapeHtml(b.notes) + '</div>' : '') +
          '<div style="display:flex;gap:12px;flex-wrap:wrap;font-size:13px;" class="num-tabular">' +
            '<span>Total: <strong>' + escapeHtml(money(b.subtotal)) + '</strong></span>' +
            '<span>Anticipo 50%: <strong>' + escapeHtml(money(b.advance_required)) + '</strong></span>' +
            '<span>Saldo: <strong>' + escapeHtml(money(b.remaining_balance)) + '</strong></span>' +
          '</div>' +
          '<div class="booking-actions">' +
            (b.status !== 'Confirmada' && b.status !== 'Completada' ? '<button type="button" class="btn-xs success" data-quick-status="Confirmada">✓ Confirmar 50%</button>' : '') +
            (b.status !== 'Completada' ? '<button type="button" class="btn-xs primary" data-quick-status="Completada">★ Completada</button>' : '') +
            (b.status !== 'Liberada / Expirada' ? '<button type="button" class="btn-xs danger" data-quick-status="Liberada / Expirada">Liberar hueco</button>' : '') +
            '<button type="button" class="btn-xs wa" data-copy-wa="1">Copiar WhatsApp</button>' +
            '<button type="button" class="btn-xs" data-edit-bk="1">Editar</button>' +
            '<select class="btn-xs" data-status-select="1" style="padding:6px 8px;">' + statusOpts + '</select>' +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  function buildWhatsAppAdminMsg(b) {
    var pay = (state.data.config && state.data.config.payment_info) || {};
    var accLines = Array.isArray(pay.accounts) && pay.accounts.length
      ? pay.accounts.map(function (a) { return '• ' + (a.bank || 'Banco') + ': ' + (a.number || '') + (a.holder ? ' (' + a.holder + ')' : ''); }).join('\n')
      : '• Transferencia bancaria (consulta cuenta por aquí)';

    var timeLabel = String(b.start_time).toUpperCase() === 'CONSULTAR' ? 'horario por confirmar' : formatTime12(b.start_time);

    if (b.status === 'Confirmada') {
      return [
        '¡Hola ' + b.customer_name + '! Tu cita en Chocho! quedó CONFIRMADA ✨',
        '• Código: ' + b.booking_id,
        '• Fecha y hora: ' + b.date + ' a las ' + timeLabel,
        '• Servicios: ' + b.services_summary,
        '• Saldo pendiente en salón (50%): ' + money(b.remaining_balance),
        '¡Te esperamos!'
      ].join('\n');
    }

    return [
      '¡Hola ' + b.customer_name + '! Recibimos tu solicitud en Chocho! 💅',
      '• Código: ' + b.booking_id,
      '• Fecha y hora: ' + b.date + ' (' + timeLabel + ')',
      '• Servicios: ' + b.services_summary,
      '• Total: ' + money(b.subtotal) + ' | Anticipo 50%: ' + money(b.advance_required),
      'Para confirmar tu espacio, envíanos el comprobante de transferencia:',
      accLines
    ].join('\n');
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast('Mensaje de WhatsApp copiado');
      }).catch(function () {
        window.prompt('Copia el mensaje:', text);
      });
    } else {
      window.prompt('Copia el mensaje:', text);
    }
  }

  function openBookingModal(existing) {
    var $status = document.getElementById('bkStatus');
    $status.innerHTML = (CFG.STATUS_LIST || []).map(function (st) {
      return '<option value="' + escapeHtml(st) + '">' + escapeHtml(st) + '</option>';
    }).join('');

    var $newFields = document.getElementById('bkNewFields');
    if (existing) {
      document.getElementById('bkModalTitle').textContent = 'Editar cita ' + existing.booking_id;
      document.getElementById('bkEditId').value = existing.booking_id;
      $newFields.style.display = 'none';
      document.getElementById('bkSpec').value = existing.specialist === 'Bianca' ? 'Bianca' : 'Meybol';
      $status.value = existing.status;
      document.getElementById('bkDate').value = existing.date;
      document.getElementById('bkTime').value = String(existing.start_time).toUpperCase() === 'CONSULTAR' ? '' : existing.start_time;
      document.getElementById('bkSubtotal').value = existing.subtotal;
      document.getElementById('bkDuration').value = existing.total_duration_min || 60;
      document.getElementById('bkNotes').value = existing.notes || '';
    } else {
      document.getElementById('bkModalTitle').textContent = 'Nueva cita manual (' + roleLabel(state.role) + ')';
      document.getElementById('bkEditId').value = '';
      $newFields.style.display = '';
      document.getElementById('bkName').value = '';
      document.getElementById('bkPhone').value = '';
      document.getElementById('bkDate').value = toYmd(0);
      document.getElementById('bkTime').value = '09:00';
      document.getElementById('bkSubtotal').value = '';
      document.getElementById('bkDuration').value = '60';
      document.getElementById('bkNotes').value = '';
      $status.value = 'Confirmada';
      document.getElementById('bkSpec').value = state.role === 'Admin_Prima' ? 'Bianca' : 'Meybol';

      var activeSrvs = (state.data.services || []).filter(function (s) { return s.availability !== 'discontinued'; });
      document.getElementById('bkServiceChecks').innerHTML = activeSrvs.map(function (s) {
        return '<label style="display:flex;align-items:center;gap:8px;font-size:13px;"><input type="checkbox" value="' + escapeHtml(s.id) + '" /> ' + escapeHtml(s.title) + ' (' + escapeHtml(money(s.price)) + ')</label>';
      }).join('');
    }
    openModal('bookingModal');
  }

  // ---------------- TAB 2: SERVICIOS ----------------
  function renderServicesAdmin() {
    var list = state.data.services || [];
    var $el = document.getElementById('servicesAdminList');
    if (!list.length) {
      $el.innerHTML = '<div class="card" style="padding:18px;text-align:center;color:var(--ch-muted);">Sin servicios registrados.</div>';
      return;
    }

    $el.innerHTML = list.map(function (s) {
      var imgHtml = s.image_link
        ? '<img src="' + escapeHtml(s.image_link) + '" class="srv-admin-thumb" alt="" />'
        : '<div class="srv-admin-thumb"><img src="./assets/brand/chocho-isotipo-positivo.png" style="height:36px;opacity:0.75;" /></div>';

      return (
        '<article class="card srv-admin-card" data-srv-id="' + escapeHtml(s.id) + '">' +
          imgHtml +
          '<div style="flex:1;min-width:0;">' +
            '<div style="font-weight:700;font-size:15px;">' + escapeHtml(s.title) + '</div>' +
            '<div style="font-size:12.5px;color:var(--ch-muted);" class="num-tabular">' +
              escapeHtml(s.custom_label_0 || 'General') + ' · ' +
              (Number(s.price) > 0 ? escapeHtml(money(s.price)) : '<strong>Consultar (0)</strong>') +
              ' · ' + (s.duration_min || 0) + ' min · Ventas: ' + (s.sales_count || 0) +
            '</div>' +
            '<div style="margin-top:4px;"><span class="badge ' + (s.availability === 'in stock' ? 'badge-success' : 'badge-warn') + '">' + escapeHtml(s.availability) + '</span></div>' +
          '</div>' +
          '<button type="button" class="btn-xs primary" data-edit-srv="1">Editar</button>' +
        '</article>'
      );
    }).join('');
  }

  function openServiceModal(srv) {
    document.getElementById('srvModalTitle').textContent = srv ? 'Editar servicio' : 'Nuevo servicio';
    document.getElementById('srvId').value = srv ? srv.id : '';
    document.getElementById('srvTitle').value = srv ? srv.title : '';
    document.getElementById('srvDesc').value = srv ? srv.description : '';
    document.getElementById('srvCat').value = srv ? (srv.custom_label_0 || 'Manicure') : 'Manicure';
    document.getElementById('srvAvail').value = srv ? (srv.availability || 'in stock') : 'in stock';
    document.getElementById('srvPrice').value = srv ? srv.price : 0;
    document.getElementById('srvDur').value = srv ? (srv.duration_min || 60) : 60;
    document.getElementById('srvImageLink').value = srv ? (srv.image_link || '') : '';
    document.getElementById('srvPhotoFile').value = '';
    document.getElementById('srvPhotoPreview').innerHTML = (srv && srv.image_link)
      ? '<img src="' + escapeHtml(srv.image_link) + '" style="height:84px;border-radius:10px;object-fit:cover;" />'
      : '';
    openModal('serviceModal');
  }

  function compressAndUploadPhoto(file) {
    var $prev = document.getElementById('srvPhotoPreview');
    $prev.innerHTML = '<span style="font-size:12.5px;color:var(--ch-primary);">Comprimiendo y subiendo a Drive...</span>';

    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var maxSide = 900;
        var w = img.width;
        var h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w >= h) { h = Math.round(h * maxSide / w); w = maxSide; }
          else { w = Math.round(w * maxSide / h); h = maxSide; }
        }
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        var dataUrl = canvas.toDataURL('image/jpeg', 0.82);

        apiPost({
          action: 'adminUploadImage',
          filename: (file.name || 'servicio.jpg').replace(/\.[^.]+$/, '') + '.jpg',
          mimeType: 'image/jpeg',
          base64: dataUrl
        }).then(function (res) {
          if (!res || !res.ok) {
            $prev.innerHTML = '';
            showToast((res && res.message) || 'Error al subir imagen');
            return;
          }
          document.getElementById('srvImageLink').value = res.image_link;
          $prev.innerHTML = '<img src="' + escapeHtml(res.image_link) + '" style="height:84px;border-radius:10px;object-fit:cover;" />';
          showToast('Foto subida a Drive');
        }).catch(function () {
          $prev.innerHTML = '';
          showToast('Error de red al subir foto');
        });
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  // ---------------- TAB 3: HORARIOS Y BLOQUEOS ----------------
  function renderScheduleTab() {
    var av = state.data.availability || [];
    var cfgBuf = av.find(function (r) { return r.type === 'CONFIG'; });
    document.getElementById('bufferMinInput').value = cfgBuf ? cfgBuf.buffer_min : 15;

    var bases = av.filter(function (r) { return r.type === 'BASE_SCHEDULE'; });
    var dayLabels = { '1': 'Lun', '2': 'Mar', '3': 'Mié', '4': 'Jue', '5': 'Vie', '6': 'Sáb', '7': 'Dom' };

    document.getElementById('baseSchedulesList').innerHTML = bases.map(function (b) {
      var daysArr = String(b.day_of_week || '').split(',').map(function (x) { return x.trim(); });
      var checks = ['1','2','3','4','5','6','7'].map(function (d) {
        return '<label class="day-chk"><input type="checkbox" data-day="' + d + '" ' + (daysArr.indexOf(d) !== -1 ? 'checked' : '') + ' /> ' + dayLabels[d] + '</label>';
      }).join('');

      return (
        '<div class="card" style="padding:14px;" data-avail-id="' + escapeHtml(b.id) + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
            '<strong>' + escapeHtml(b.specialist) + ' — ' + escapeHtml(b.notes || b.id) + '</strong>' +
            '<label style="font-size:12.5px;display:flex;align-items:center;gap:5px;"><input type="checkbox" data-active="1" ' + (b.active ? 'checked' : '') + ' /> Activo</label>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:8px;">' +
            '<div class="field"><label>Entrada</label><input type="time" data-f="start_time" class="input num-tabular" value="' + escapeHtml(b.start_time) + '" /></div>' +
            '<div class="field"><label>Salida</label><input type="time" data-f="end_time" class="input num-tabular" value="' + escapeHtml(b.end_time) + '" /></div>' +
            '<div class="field"><label>Almuerzo inicio</label><input type="time" data-f="lunch_start" class="input num-tabular" value="' + escapeHtml(b.lunch_start) + '" /></div>' +
            '<div class="field"><label>Almuerzo fin</label><input type="time" data-f="lunch_end" class="input num-tabular" value="' + escapeHtml(b.lunch_end) + '" /></div>' +
          '</div>' +
          '<div class="days-checks" style="margin-bottom:10px;">' + checks + '</div>' +
          '<button type="button" class="btn-xs primary" data-save-base="1">Guardar horario</button>' +
        '</div>'
      );
    }).join('');

    var blocks = av.filter(function (r) { return r.type === 'BLOCK'; });
    document.getElementById('blocksList').innerHTML = blocks.length
      ? blocks.map(function (bl) {
          var range = (bl.start_time && bl.end_time) ? (bl.start_time + ' – ' + bl.end_time) : 'Todo el día';
          return (
            '<div class="card" style="padding:11px 14px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:10px;" data-block-id="' + escapeHtml(bl.id) + '">' +
              '<div><strong class="num-tabular">' + escapeHtml(bl.date) + ' · ' + escapeHtml(range) + '</strong> <span class="badge badge-purple">' + escapeHtml(bl.specialist) + '</span>' +
              (bl.notes ? '<div style="font-size:12.5px;color:var(--ch-muted);">' + escapeHtml(bl.notes) + '</div>' : '') +
              '</div>' +
              '<button type="button" class="btn-xs danger" data-del-block="1">Quitar</button>' +
            '</div>'
          );
        }).join('')
      : '<div class="card" style="padding:14px;font-size:13px;color:var(--ch-muted);">No hay bloqueos puntuales activos.</div>';

    var c = state.data.config || {};
    document.getElementById('cfgWhatsapp').value = c.whatsapp || '505866611440';
    document.getElementById('cfgPixelId').value = c.pixel_id || '';
    var accs = (c.payment_info && Array.isArray(c.payment_info.accounts)) ? c.payment_info.accounts : [];
    document.getElementById('cfgAccountsText').value = accs.map(function (a) {
      return [a.bank || '', a.number || '', a.holder || ''].join(' | ');
    }).join('\n');
  }

  // ---------------- TAB 4: VENTAS Y ROAS ----------------
  function renderRoasTab() {
    var period = document.getElementById('roasPeriodFilter').value;
    var minDate = period === '7d' ? toYmd(-7) : (period === '30d' ? toYmd(-30) : '0000-00-00');

    var bookings = (state.data.bookings || []).filter(function (b) { return b.date >= minDate; });
    var spends = (state.data.ad_spend || []).filter(function (sp) { return !sp.period_end || sp.period_end >= minDate; });

    var completedRev = 0;
    var confirmedRev = 0;
    var effectiveCount = 0;
    var totalSpend = 0;
    var campMap = {};

    bookings.forEach(function (b) {
      var st = b.status;
      var sub = Number(b.subtotal) || 0;
      var isEff = (st === 'Confirmada' || st === 'En atención' || st === 'Completada');
      if (st === 'Completada') completedRev += sub;
      else if (st === 'Confirmada' || st === 'En atención') confirmedRev += sub;

      if (isEff) {
        effectiveCount++;
        var cName = b.utm_campaign || '(Orgánico / Directo)';
        if (!campMap[cName]) campMap[cName] = { bookings: 0, rev: 0, spend: 0 };
        campMap[cName].bookings++;
        campMap[cName].rev += sub;
      }
    });

    spends.forEach(function (sp) {
      var amt = Number(sp.amount_spent) || 0;
      totalSpend += amt;
      var cName = sp.utm_campaign || '(Sin campaña)';
      if (!campMap[cName]) campMap[cName] = { bookings: 0, rev: 0, spend: 0 };
      campMap[cName].spend += amt;
    });

    var totalEffectiveRev = completedRev + confirmedRev;
    var roas = totalSpend > 0 ? (totalEffectiveRev / totalSpend).toFixed(2) + 'x' : '—';
    var cpa = (totalSpend > 0 && effectiveCount > 0) ? money(totalSpend / effectiveCount) : '—';

    document.getElementById('roasKpis').innerHTML =
      '<div class="card kpi-card"><span class="kpi-label">Completadas</span><span class="kpi-val num-tabular">' + escapeHtml(money(completedRev)) + '</span></div>' +
      '<div class="card kpi-card"><span class="kpi-label">Confirmadas en agenda</span><span class="kpi-val num-tabular">' + escapeHtml(money(confirmedRev)) + '</span></div>' +
      '<div class="card kpi-card"><span class="kpi-label">Citas efectivas</span><span class="kpi-val num-tabular">' + effectiveCount + '</span></div>' +
      '<div class="card kpi-card"><span class="kpi-label">Gasto Meta Ads</span><span class="kpi-val num-tabular">' + escapeHtml(money(totalSpend)) + '</span></div>' +
      '<div class="card kpi-card"><span class="kpi-label">ROAS Real</span><span class="kpi-val num-tabular">' + escapeHtml(roas) + '</span></div>' +
      '<div class="card kpi-card"><span class="kpi-label">Costo por cita</span><span class="kpi-val num-tabular">' + escapeHtml(cpa) + '</span></div>';

    var topSrvs = (state.data.services || []).slice().sort(function (a, b) {
      return (Number(b.revenue_total) || 0) - (Number(a.revenue_total) || 0) || (Number(b.sales_count) || 0) - (Number(a.sales_count) || 0);
    });
    document.getElementById('topServicesTable').innerHTML =
      '<table><thead><tr><th>Servicio</th><th>Ventas</th><th>Ingresos</th></tr></thead><tbody>' +
      topSrvs.map(function (s) {
        return '<tr><td>' + escapeHtml(s.title) + '</td><td class="num-tabular">' + (s.sales_count || 0) + '</td><td class="num-tabular"><strong>' + escapeHtml(money(s.revenue_total || 0)) + '</strong></td></tr>';
      }).join('') +
      '</tbody></table>';

    var campKeys = Object.keys(campMap);
    document.getElementById('campaignsTable').innerHTML = campKeys.length
      ? '<table><thead><tr><th>Campaña</th><th>Citas</th><th>Ingresos</th><th>Gasto</th><th>ROAS</th></tr></thead><tbody>' +
        campKeys.map(function (k) {
          var c = campMap[k];
          var r = c.spend > 0 ? (c.rev / c.spend).toFixed(2) + 'x' : '—';
          return '<tr><td>' + escapeHtml(k) + '</td><td class="num-tabular">' + c.bookings + '</td><td class="num-tabular">' + escapeHtml(money(c.rev)) + '</td><td class="num-tabular">' + escapeHtml(money(c.spend)) + '</td><td class="num-tabular"><strong>' + r + '</strong></td></tr>';
        }).join('') +
        '</tbody></table>'
      : '<div style="font-size:13px;color:var(--ch-muted);">Aún no hay citas ni gastos registrados en este periodo.</div>';
  }

  // ---------------- EVENTOS ----------------
  document.getElementById('toggleTokenVis').addEventListener('click', function () {
    var inp = document.getElementById('setupToken');
    inp.type = inp.type === 'password' ? 'text' : 'password';
  });

  document.getElementById('connectBtn').addEventListener('click', function () {
    var tok = document.getElementById('setupToken').value.trim();
    var role = document.getElementById('setupRole').value;
    if (!tok) { showToast('Pega tu API_TOKEN'); return; }
    state.token = tok;
    state.role = role;
    syncAll(true).then(function (ok) {
      if (ok) {
        localStorage.setItem(TOKEN_KEY, tok);
        localStorage.setItem(ROLE_KEY, role);
        showApp();
      }
    });
  });

  $syncNowBtn.addEventListener('click', function () { syncAll(true); });

  $openConfigBtn.addEventListener('click', function () {
    document.getElementById('cfgDeviceRole').value = state.role;
    openModal('configModal');
  });

  document.getElementById('saveRoleBtn').addEventListener('click', function () {
    state.role = document.getElementById('cfgDeviceRole').value;
    localStorage.setItem(ROLE_KEY, state.role);
    closeModal('configModal');
    showToast('Rol actualizado: ' + roleLabel(state.role));
    syncAll(false);
  });

  document.getElementById('logoutTokenBtn').addEventListener('click', function () {
    localStorage.removeItem(TOKEN_KEY);
    state.token = '';
    closeModal('configModal');
    showSetup();
  });

  $bottomNav.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-tab]');
    if (!btn) return;
    state.activeTab = btn.getAttribute('data-tab');
    ['tabAgenda', 'tabServices', 'tabSchedule', 'tabRoas'].forEach(function (t) {
      document.getElementById(t).style.display = t === state.activeTab ? '' : 'none';
    });
    Array.prototype.forEach.call($bottomNav.querySelectorAll('.nav-btn'), function (el) {
      el.classList.toggle('active', el === btn);
    });
  });

  document.getElementById('agendaDateFilters').addEventListener('click', function (e) {
    var b = e.target.closest('[data-af]');
    if (!b) return;
    state.agendaFilter = b.getAttribute('data-af');
    Array.prototype.forEach.call(this.querySelectorAll('.pill'), function (el) { el.classList.toggle('active', el === b); });
    renderAgenda();
  });

  document.getElementById('agendaSpecFilters').addEventListener('click', function (e) {
    var b = e.target.closest('[data-sf]');
    if (!b) return;
    state.specFilter = b.getAttribute('data-sf');
    Array.prototype.forEach.call(this.querySelectorAll('.pill'), function (el) { el.classList.toggle('active', el === b); });
    renderAgenda();
  });

  document.getElementById('bookingsList').addEventListener('click', function (e) {
    var card = e.target.closest('[data-bk-id]');
    if (!card) return;
    var id = card.getAttribute('data-bk-id');
    var booking = (state.data.bookings || []).find(function (x) { return x.booking_id === id; });
    if (!booking) return;

    var qBtn = e.target.closest('[data-quick-status]');
    if (qBtn) {
      var st = qBtn.getAttribute('data-quick-status');
      apiPost({ action: 'adminUpdateBooking', booking_id: id, status: st }).then(function (res) {
        if (!res || !res.ok) { showToast((res && res.message) || 'Error'); return; }
        showToast('Cita ' + st);
        syncAll(false);
      });
      return;
    }

    if (e.target.closest('[data-copy-wa]')) {
      copyToClipboard(buildWhatsAppAdminMsg(booking));
      return;
    }

    if (e.target.closest('[data-edit-bk]')) {
      openBookingModal(booking);
    }
  });

  document.getElementById('bookingsList').addEventListener('change', function (e) {
    if (!e.target.matches('[data-status-select]')) return;
    var card = e.target.closest('[data-bk-id]');
    if (!card) return;
    var id = card.getAttribute('data-bk-id');
    apiPost({ action: 'adminUpdateBooking', booking_id: id, status: e.target.value }).then(function (res) {
      if (!res || !res.ok) { showToast((res && res.message) || 'Error'); return; }
      showToast('Estado actualizado');
      syncAll(false);
    });
  });

  document.getElementById('newBookingModalBtn').addEventListener('click', function () { openBookingModal(null); });

  document.getElementById('saveBookingBtn').addEventListener('click', function () {
    var editId = document.getElementById('bkEditId').value;
    var spec = document.getElementById('bkSpec').value;
    var status = document.getElementById('bkStatus').value;
    var date = document.getElementById('bkDate').value;
    var time = document.getElementById('bkTime').value;
    var sub = document.getElementById('bkSubtotal').value;
    var dur = document.getElementById('bkDuration').value;
    var notes = document.getElementById('bkNotes').value;

    if (editId) {
      apiPost({
        action: 'adminUpdateBooking',
        booking_id: editId,
        specialist: spec,
        status: status,
        date: date,
        start_time: time || 'CONSULTAR',
        subtotal: sub,
        total_duration_min: dur,
        notes: notes
      }).then(function (res) {
        if (!res || !res.ok) { showToast((res && res.message) || 'Error al guardar'); return; }
        closeModal('bookingModal');
        showToast('Cita actualizada');
        syncAll(false);
      });
    } else {
      var name = document.getElementById('bkName').value.trim();
      var phone = document.getElementById('bkPhone').value.trim();
      var checked = Array.prototype.slice.call(document.querySelectorAll('#bkServiceChecks input:checked')).map(function (c) { return c.value; });
      apiPost({
        action: 'adminCreateBooking',
        origen: state.role,
        forceSlot: true,
        customer_name: name,
        phone: phone,
        specialist: spec,
        status: status,
        service_ids: checked,
        custom_summary: checked.length ? '' : 'Servicio directo salón',
        custom_duration_min: dur,
        custom_subtotal: sub,
        date: date,
        start_time: time || '09:00',
        notes: notes
      }).then(function (res) {
        if (!res || !res.ok) { showToast((res && res.message) || 'Error al crear'); return; }
        closeModal('bookingModal');
        showToast('Cita creada');
        syncAll(false);
      });
    }
  });

  document.getElementById('newServiceBtn').addEventListener('click', function () { openServiceModal(null); });
  document.getElementById('servicesAdminList').addEventListener('click', function (e) {
    if (!e.target.closest('[data-edit-srv]')) return;
    var card = e.target.closest('[data-srv-id]');
    var id = card.getAttribute('data-srv-id');
    var srv = (state.data.services || []).find(function (s) { return s.id === id; });
    if (srv) openServiceModal(srv);
  });

  document.getElementById('srvPhotoFile').addEventListener('change', function (e) {
    if (e.target.files && e.target.files[0]) {
      compressAndUploadPhoto(e.target.files[0]);
    }
  });

  document.getElementById('saveServiceBtn').addEventListener('click', function () {
    apiPost({
      action: 'adminSaveService',
      service: {
        id: document.getElementById('srvId').value,
        title: document.getElementById('srvTitle').value,
        description: document.getElementById('srvDesc').value,
        custom_label_0: document.getElementById('srvCat').value,
        availability: document.getElementById('srvAvail').value,
        price: document.getElementById('srvPrice').value,
        duration_min: document.getElementById('srvDur').value,
        image_link: document.getElementById('srvImageLink').value
      }
    }).then(function (res) {
      if (!res || !res.ok) { showToast((res && res.message) || 'Error al guardar servicio'); return; }
      closeModal('serviceModal');
      showToast('Servicio guardado');
      syncAll(false);
    });
  });

  document.getElementById('saveBufferBtn').addEventListener('click', function () {
    var val = Number(document.getElementById('bufferMinInput').value) || 0;
    apiPost({
      action: 'adminSaveAvailability',
      item: {
        id: 'cfg_buffer',
        type: 'CONFIG',
        specialist: 'ALL',
        buffer_min: val,
        active: true,
        notes: 'Buffer de limpieza entre citas en minutos'
      }
    }).then(function (res) {
      if (!res || !res.ok) { showToast((res && res.message) || 'Error'); return; }
      showToast('Buffer actualizado a ' + val + ' min');
      syncAll(false);
    });
  });

  document.getElementById('baseSchedulesList').addEventListener('click', function (e) {
    if (!e.target.closest('[data-save-base]')) return;
    var box = e.target.closest('[data-avail-id]');
    var id = box.getAttribute('data-avail-id');
    var orig = (state.data.availability || []).find(function (a) { return a.id === id; });
    if (!orig) return;

    var days = Array.prototype.slice.call(box.querySelectorAll('[data-day]:checked')).map(function (c) { return c.getAttribute('data-day'); }).join(',');
    apiPost({
      action: 'adminSaveAvailability',
      item: {
        id: id,
        type: 'BASE_SCHEDULE',
        specialist: orig.specialist,
        day_of_week: days,
        start_time: box.querySelector('[data-f="start_time"]').value,
        end_time: box.querySelector('[data-f="end_time"]').value,
        lunch_start: box.querySelector('[data-f="lunch_start"]').value,
        lunch_end: box.querySelector('[data-f="lunch_end"]').value,
        buffer_min: orig.buffer_min,
        active: box.querySelector('[data-active]').checked,
        notes: orig.notes
      }
    }).then(function (res) {
      if (!res || !res.ok) { showToast((res && res.message) || 'Error'); return; }
      showToast('Horario guardado');
      syncAll(false);
    });
  });

  document.getElementById('addBlockBtn').addEventListener('click', function () {
    var date = document.getElementById('blockDate').value;
    if (!date) { showToast('Elige la fecha a bloquear'); return; }
    apiPost({
      action: 'adminSaveAvailability',
      item: {
        type: 'BLOCK',
        specialist: document.getElementById('blockSpec').value,
        date: date,
        start_time: document.getElementById('blockStart').value,
        end_time: document.getElementById('blockEnd').value,
        active: true,
        notes: document.getElementById('blockNotes').value
      }
    }).then(function (res) {
      if (!res || !res.ok) { showToast((res && res.message) || 'Error'); return; }
      document.getElementById('blockNotes').value = '';
      showToast('Bloqueo agregado');
      syncAll(false);
    });
  });

  document.getElementById('blocksList').addEventListener('click', function (e) {
    if (!e.target.closest('[data-del-block]')) return;
    var row = e.target.closest('[data-block-id]');
    apiPost({ action: 'adminDeleteAvailability', id: row.getAttribute('data-block-id') }).then(function (res) {
      if (!res || !res.ok) { showToast('Error al quitar bloqueo'); return; }
      showToast('Bloqueo eliminado');
      syncAll(false);
    });
  });

  document.getElementById('savePublicCfgBtn').addEventListener('click', function () {
    var lines = document.getElementById('cfgAccountsText').value.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    var accounts = lines.map(function (l) {
      var p = l.split('|').map(function (x) { return x.trim(); });
      return { bank: p[0] || '', number: p[1] || '', holder: p[2] || '' };
    });
    apiPost({
      action: 'adminSaveConfig',
      whatsapp: document.getElementById('cfgWhatsapp').value,
      pixel_id: document.getElementById('cfgPixelId').value,
      payment_info: {
        method: 'Transferencia bancaria',
        accounts: accounts,
        note: accounts.length ? '' : 'Solicita los datos de cuenta vigentes por WhatsApp si aún no aparecen aquí.'
      }
    }).then(function (res) {
      if (!res || !res.ok) { showToast('Error al guardar config'); return; }
      showToast('Configuración pública guardada');
      syncAll(false);
    });
  });

  document.getElementById('roasPeriodFilter').addEventListener('change', renderRoasTab);

  document.getElementById('saveSpendBtn').addEventListener('click', function () {
    var amt = document.getElementById('spendAmount').value;
    if (!amt) { showToast('Ingresa el monto invertido'); return; }
    apiPost({
      action: 'adminSaveAdSpend',
      spend: {
        period_start: document.getElementById('spendStart').value || toYmd(-7),
        period_end: document.getElementById('spendEnd').value || toYmd(0),
        utm_campaign: document.getElementById('spendCampaign').value,
        amount_spent: amt,
        currency: 'NIO',
        platform: 'Meta Ads',
        notes: document.getElementById('spendNotes').value
      }
    }).then(function (res) {
      if (!res || !res.ok) { showToast('Error al guardar gasto'); return; }
      document.getElementById('spendAmount').value = '';
      document.getElementById('spendNotes').value = '';
      showToast('Gasto Meta Ads registrado');
      syncAll(false);
    });
  });

  document.getElementById('downloadEventsCsvBtn').addEventListener('click', function () {
    window.open(API_URL + '?action=exportAdsCsv&token=' + encodeURIComponent(state.token), '_blank', 'noopener');
  });

  document.getElementById('copyDpaUrlBtn').addEventListener('click', function () {
    copyToClipboard(API_URL + '?action=dpaFeed');
  });

  document.addEventListener('click', function (e) {
    var closeBtn = e.target.closest('[data-close]');
    if (closeBtn) closeModal(closeBtn.getAttribute('data-close'));
    if (e.target.classList && e.target.classList.contains('modal-backdrop')) {
      e.target.classList.remove('open');
    }
  });

  // Boot
  (function init() {
    var savedToken = localStorage.getItem(TOKEN_KEY) || '';
    var savedRole = localStorage.getItem(ROLE_KEY) || 'Admin_Mama';
    var urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('shortcut') === '1') savedRole = 'Shortcut';

    state.role = savedRole;
    document.getElementById('setupRole').value = savedRole;
    document.getElementById('blockDate').value = toYmd(0);
    document.getElementById('spendStart').value = toYmd(-7);
    document.getElementById('spendEnd').value = toYmd(0);

    if (savedToken) {
      state.token = savedToken;
      showApp();
      syncAll(false);
    } else {
      showSetup();
    }
  })();
})();
