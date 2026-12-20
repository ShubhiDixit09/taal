// TAAL Sahayak — Nikki / Dharti-Style 2-Stage Digital Assistant
// Offline, zero external APIs, English / हिन्दी / ਪੰਜਾਬੀ, voice-assisted, TAAL-only scope.
(function () {
  const LANG_KEY = 'taal_assistant_lang_v2';
  const NAME_KEY = 'taal_assistant_name';
  const STARTED_KEY = 'taal_assistant_started';

  const I18N = {
    en: {
      callout: 'NEED HELP? ASK TAAL',
      splashTitle: 'TAAL Digital Assistant',
      splashSub: 'Interactive Guide · Navigation, Live Metrics & Open Math',
      step1: 'Step 1 · Choose Language',
      step2: 'Step 2 · Your Name (Optional)',
      namePlaceholder: 'Enter your name',
      startBtn: 'Start Assistant →',
      headerName: 'TAAL Sahayak',
      headerSub: 'Your Digital Assistant',
      profileBtn: 'Profile',
      inputPlaceholder: 'Ask about TAAL or say "Open The Problem"…',
      listenLabel: 'Listen',
      listening: 'Listening…',
      micUnsupported: 'Voice input is not supported in this browser. Please type your message.',
      welcome1: (n) => `Namaskaar${n ? ' ' + n : ''} 🙏`,
      welcome2:
        'I am TAAL Sahayak, your offline digital guide for this portal. I can explain live metrics, switch modes or themes, and navigate straight to any page. I only answer TAAL-related queries.',
      welcome3: 'What can I do for you today?',
      refusal:
        'I can only provide professional assistance related to the TAAL website and its functionalities (navigation, DPI metrics, simulations, themes, privacy, and custom data upload). Please ask a question about TAAL.',
      chips: [
        { label: 'Current DPI', q: 'What is the current DPI?' },
        { label: 'The Problem', q: 'Open The Problem' },
        { label: 'How Math Works', q: 'Open How Math Works' },
        { label: 'Polyrhythm Mode', q: 'Switch to Polyrhythm' },
        { label: 'Add Data', q: 'Open Add Data' },
        { label: 'Transformer Load', q: 'Check transformer load' },
      ],
      navDone: {
        overview: 'Navigated to Overview — showing the monument banner, live KPIs, and platform modules.',
        dpi: 'Navigated to DPI Dial — showing the 60-minute Kuramoto Observatory, live sliders, and queue chart.',
        cascade: 'Navigated to Cascade — showing the 90-minute lag propagation chain.',
        twin: 'Navigated to Corridor Twin — showing active nodes and protected residential mohalla lanes.',
        systems: 'Navigated to Transit & Energy — showing dual-station balance, IEEE C57.91 derating, and swap VPP.',
        places: 'Navigated to Places & Gallery — showing Delhi monuments, cool corridors, and local merchant boosters.',
        validation: 'Navigated to Validation — showing the live OLS regression and corridor scorecard.',
        data: 'Navigated to + Add Data — create a custom street/place, upload CSV/JSON, or push live API batches.',
        problem: 'Navigated to The Problem — showing the 5-stage visual flowchart, 6,000-visitor bar comparison, and 9 Delhi pacemakers.',
        math: 'Navigated to How Math Works — showing every equation in plain English, interactive DPI/HHI demos, and the glossary.',
      },
      modeSwitched: (m) => `Switched simulation mode to ${m === 'polyrhythm' ? 'Polyrhythm (staggered waves)' : 'Unison (baseline surge)'}. All live numbers are updating now.`,
      themeSwitched: (t) => `Switched portal theme to ${t}.`,
      about:
        'TAAL ("Turning Delhi’s Unison into Polyrhythm") measures, forecasts, and breaks up synchronized visitor decisions across coupled transport and energy systems without herding, spoiled trips, or cost-shifting onto residents.',
      dpiExplain: (d) =>
        d
          ? `Current Window DPI R(t) for ${d.corridor.name} (${d.mode}) is ${d.kuramoto_window.r.toFixed(3)} with mean phase Ψ = ${d.kuramoto_24h.mean_time} and variance ${d.kuramoto_window.circular_variance.toFixed(3)}.`
          : 'The Decision-Phase Index (DPI) uses Kuramoto order parameter R(t) ∈ [0, 1] to measure decision synchrony.',
      queueExplain: (d) =>
        d
          ? `${d.corridor.name} (${d.mode}): peak inflow ${d.queue.peak_inflow_per_min}/min vs gate capacity ${d.corridor.gate_capacity_per_min}/min. Peak queue ${Math.round(d.queue.peak_queue)} people, wait ${d.queue.peak_wait_min} min. Polyrhythm capacity gain: +${d.effective_capacity.gain_pct}%.`
          : 'Discrete-minute queue simulation Q(t) = max(0, Q(t−1) + a(t) − C) tracks real overflow.',
      thermalExplain: (d) =>
        d
          ? `At ${d.cascade.thermal.ambient_temp_c}°C ambient, the ${d.cascade.thermal.rated_kva} kVA feeder derates to ${d.cascade.thermal.derated_kva} kVA (-${d.cascade.thermal.derating_pct}%). Load: ${d.cascade.thermal.load_kva} kVA (${d.cascade.thermal.loading_pct_derated}%), hot-spot ${d.cascade.thermal.hot_spot_temp_c}°C, aging ${d.cascade.thermal.aging_factor}×.`
          : 'IEEE C57.91 thermal derating tracks safe transformer load under extreme Delhi heat.',
      uploadHelp:
        'Open "+ Add Data" to: (1) create a custom place/street, (2) upload CSV/JSON with timestamp, node, event_type, count, or (3) send live batches to POST /api/ingest/events.',
      privacyHelp:
        'DPDP Act 2023 compliance: aggregate-only telemetry, zero PII stored, automatic stripping of name/phone/email/Aadhaar/IP on upload, plus optional Laplace DP (ε = 0.5).',
      residentHelp: (d) =>
        d
          ? `Resident Shield is ${d.resident_shield.auto_veto_triggered ? 'VETOING' : 'CLEAR'}. Estimated noise ${d.resident_shield.estimated_noise_db} dB (limit 55 dB), burden delta ${d.resident_shield.burden_delta}.`
          : 'Resident Shield auto-vetoes interventions that exceed noise, curfew, or feeder thresholds.',
      olsHelp: (d) =>
        d && d.regression?.sufficient_data
          ? `OLS test: Model A (Volume) R² = ${d.regression.model_a.r2.toFixed(3)} vs Model B (Volume + DPI) R² = ${d.regression.model_b.r2.toFixed(3)} (+${d.regression.delta_r2.toFixed(3)} R², ${d.regression.rmse_reduction_pct}% lower RMSE).`
          : 'Validation compares Volume-only vs Volume + DPI using real OLS regression.',
      herdingHelp: (d) =>
        d
          ? `Current HHI = ${d.herding.hhi.toFixed(3)} (${d.herding.herding_risk ? 'above 0.38 limit' : 'healthy diversity'}). Entropy ${(d.herding.normalized_entropy * 100).toFixed(0)}%.`
          : 'Herding is guarded by HHI ≤ 0.38 and lottery diversity floors.',
      themesHelp:
        '4 civic themes are available in the top bar: Civic Navy & Saffron, Forest Civic Green, Royal Heritage Plum, and Evening Civic Slate.',
      menuHelp:
        'I can navigate any tab (Overview, DPI Dial, Cascade, Corridor Twin, Transit & Energy, Places, Validation, Add Data, The Problem, How Math Works), read live metrics, or switch modes and themes.',
      speechLocale: 'en-IN',
    },
    hi: {
      callout: 'मदद चाहिए? TAAL से पूछें',
      splashTitle: 'TAAL डिजिटल सहायक',
      splashSub: 'इंटरएक्टिव गाइड · नेविगेशन, लाइव आँकड़े और सरल गणित',
      step1: 'चरण 1 · भाषा चुनें',
      step2: 'चरण 2 · आपका नाम (वैकल्पिक)',
      namePlaceholder: 'अपना नाम लिखें',
      startBtn: 'सहायक शुरू करें →',
      headerName: 'TAAL सहायक',
      headerSub: 'आपका डिजिटल सहायक',
      profileBtn: 'प्रोफ़ाइल',
      inputPlaceholder: 'TAAL के बारे में पूछें या बोलें…',
      listenLabel: 'सुनें',
      listening: 'सुन रहा हूँ…',
      micUnsupported: 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है। कृपया टाइप करें।',
      welcome1: (n) => `नमस्कार${n ? ' ' + n : ''} 🙏`,
      welcome2:
        'मैं TAAL सहायक हूँ — इस पोर्टल के लिए आपका ऑफ़लाइन गाइड। मैं लाइव आँकड़े बता सकता हूँ, पेज खोल सकता हूँ और मोड या थीम बदल सकता हूँ। मैं केवल TAAL से जुड़े प्रश्नों का उत्तर देता हूँ।',
      welcome3: 'आज मैं आपकी क्या मदद कर सकता हूँ?',
      refusal:
        'मैं केवल TAAL वेबसाइट और इसकी कार्यप्रणाली (नेविगेशन, DPI आँकड़े, सिमुलेशन, थीम, प्राइवेसी और CSV/API डेटा अपलोड) से संबंधित पेशेवर सहायता दे सकता हूँ। कृपया TAAL से जुड़ा प्रश्न पूछें।',
      chips: [
        { label: 'वर्तमान DPI', q: 'वर्तमान DPI क्या है?' },
        { label: 'समस्या क्या है', q: 'समस्या पेज खोलो' },
        { label: 'गणित समझें', q: 'गणित पेज खोलो' },
        { label: 'पॉलीरिद्म मोड', q: 'पॉलीरिद्म चालू करो' },
        { label: 'डेटा जोड़ें', q: 'डेटा जोड़ें पेज खोलो' },
        { label: 'ट्रांसफ़ॉर्मर लोड', q: 'ट्रांसफ़ॉर्मर लोड बताओ' },
      ],
      navDone: {
        overview: 'ओवरव्यू (Overview) पेज खुल गया है।',
        dpi: 'DPI Dial पेज खुल गया है — यहाँ 60-मिनट कुरामोतो डायल और क्यू ग्राफ़ हैं।',
        cascade: 'कैस्केड (Cascade) पेज खुल गया है — यहाँ 90-मिनट की श्रृंखला दिखती है।',
        twin: 'कॉरिडोर ट्विन (Corridor Twin) पेज खुल गया है — यहाँ सुरक्षित गलियाँ और नोड स्थिति हैं।',
        systems: 'ट्रांज़िट और एनर्जी पेज खुल गया है — यहाँ मेट्रो और ट्रांसफ़ॉर्मर थर्मल मॉडल है।',
        places: 'दिल्ली स्थान एवं गैलरी पेज खुल गया है — यहाँ सभी स्मारक और छायादार रास्ते हैं।',
        validation: 'वैलिडेशन पेज खुल गया है — यहाँ OLS रिग्रेशन और स्कोरकार्ड है।',
        data: '+ डेटा जोड़ें (Add Data) पेज खुल गया है — नई जगह जोड़ें या CSV/API डेटा अपलोड करें।',
        problem: 'समस्या (The Problem) पेज खुल गया है — यहाँ 5-चरणीय फ़्लोचार्ट, 6,000 विज़िटर तुलना और 9 पेसमेकर हैं।',
        math: 'गणित कैसे काम करता है (How Math Works) पेज खुल गया है — सभी फ़ॉर्मूले आसान भाषा में।',
      },
      modeSwitched: (m) => `सिमुलेशन मोड ${m === 'polyrhythm' ? 'पॉलीरिद्म (चरणबद्ध लहरें)' : 'यूनिसन (एकसाथ भीड़)'} में बदल दिया गया है।`,
      themeSwitched: (t) => `थीम ${t} में बदल दी गई है।`,
      about: 'TAAL एकसाथ आने वाली भीड़ (सिंक्रोनस निर्णयों) को मापकर और चरणबद्ध करके मेट्रो, ई-रिक्शा और बिजली ग्रिड पर दबाव कम करता है।',
      dpiExplain: (d) =>
        d
          ? `${d.corridor.name} (${d.mode}) का Window DPI R(t) = ${d.kuramoto_window.r.toFixed(3)}, औसत समय Ψ = ${d.kuramoto_24h.mean_time} और वेरियंस ${d.kuramoto_window.circular_variance.toFixed(3)} है।`
          : 'DPI कुरामोतो पैरामीटर R(t) ∈ [0, 1] से भीड़ के समय की एकरूपता मापता है।',
      queueExplain: (d) =>
        d
          ? `${d.corridor.name}: अधिकतम लाइन ${Math.round(d.queue.peak_queue)} लोग और इंतज़ार ${d.queue.peak_wait_min} मिनट है। पॉलीरिद्म क्षमता लाभ +${d.effective_capacity.gain_pct}% है।`
          : 'क्यू मॉडल हर मिनट भीड़ की कतार की गणना करता है।',
      thermalExplain: (d) =>
        d
          ? `${d.cascade.thermal.ambient_temp_c}°C तापमान पर ${d.cascade.thermal.rated_kva} kVA ट्रांसफ़ॉर्मर घटकर ${d.cascade.thermal.derated_kva} kVA रह जाता है। लोड ${d.cascade.thermal.load_kva} kVA (${d.cascade.thermal.loading_pct_derated}%) है।`
          : 'IEEE C57.91 गर्मी में ट्रांसफ़ॉर्मर क्षमता की गणना करता है।',
      uploadHelp: '"+ Add Data" खोलें — वहाँ नई जगह जोड़ें, CSV/JSON अपलोड करें या POST /api/ingest/events पर लाइव डेटा भेजें।',
      privacyHelp: 'DPDP Act 2023: केवल समग्र डेटा, नाम/फ़ोन/ईमेल/आधार अपने आप हट जाते हैं और Laplace DP (ε = 0.5) उपलब्ध है।',
      residentHelp: (d) =>
        d
          ? `रेज़िडेंट शील्ड अभी ${d.resident_shield.auto_veto_triggered ? 'वीटो में है' : 'सुरक्षित है'}। अनुमानित शोर ${d.resident_shield.estimated_noise_db} dB है।`
          : 'रेज़िडेंट शील्ड 55 dB से अधिक शोर या ओवरलोड पर ऑटो-वीटो लगाता है।',
      olsHelp: (d) =>
        d && d.regression?.sufficient_data
          ? `OLS परीक्षण: वॉल्यूम मॉडल R² = ${d.regression.model_a.r2.toFixed(3)} बनाम वॉल्यूम + DPI R² = ${d.regression.model_b.r2.toFixed(3)} (+${d.regression.delta_r2.toFixed(3)} सुधार)।`
          : 'वैलिडेशन में वॉल्यूम और वॉल्यूम+DPI मॉडल की तुलना होती है।',
      herdingHelp: (d) =>
        d
          ? `वर्तमान HHI = ${d.herding.hhi.toFixed(3)} और एन्ट्रॉपी ${(d.herding.normalized_entropy * 100).toFixed(0)}% है।`
          : 'हर्डिंग रोकने के लिए HHI ≤ 0.38 सीमा है।',
      themesHelp: '4 थीम उपलब्ध हैं: Civic Navy, Forest Civic Green, Royal Heritage Plum और Evening Civic Slate।',
      menuHelp: 'मैं किसी भी पेज को खोल सकता हूँ, लाइव DPI/लोड/क्यू आँकड़े बता सकता हूँ और मोड या थीम बदल सकता हूँ।',
      speechLocale: 'hi-IN',
    },
    pa: {
      callout: 'ਮਦਦ ਚਾਹੀਦੀ ਹੈ? TAAL ਨੂੰ ਪੁੱਛੋ',
      splashTitle: 'TAAL ਡਿਜੀਟਲ ਸਹਾਇਕ',
      splashSub: 'ਇੰਟਰਐਕਟਿਵ ਗਾਈਡ · ਨੈਵੀਗੇਸ਼ਨ, ਲਾਈਵ ਅੰਕੜੇ ਅਤੇ ਆਸਾਨ ਗਣਿਤ',
      step1: 'ਕਦਮ 1 · ਭਾਸ਼ਾ ਚੁਣੋ',
      step2: 'ਕਦਮ 2 · ਤੁਹਾਡਾ ਨਾਮ (ਚੋਣਵਾਂ)',
      namePlaceholder: 'ਆਪਣਾ ਨਾਮ ਲਿਖੋ',
      startBtn: 'ਸਹਾਇਕ ਸ਼ੁਰੂ ਕਰੋ →',
      headerName: 'TAAL ਸਹਾਇਕ',
      headerSub: 'ਤੁਹਾਡਾ ਡਿਜੀਟਲ ਸਹਾਇਕ',
      profileBtn: 'ਪ੍ਰੋਫਾਈਲ',
      inputPlaceholder: 'TAAL ਬਾਰੇ ਪੁੱਛੋ ਜਾਂ ਬੋਲੋ…',
      listenLabel: 'ਸੁਣੋ',
      listening: 'ਸੁਣ ਰਿਹਾ ਹਾਂ…',
      micUnsupported: 'ਇਸ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਆਵਾਜ਼ ਇਨਪੁਟ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਟਾਈਪ ਕਰੋ।',
      welcome1: (n) => `ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ${n ? ' ' + n : ''} 🙏`,
      welcome2:
        'ਮੈਂ TAAL ਸਹਾਇਕ ਹਾਂ — ਇਸ ਪੋਰਟਲ ਲਈ ਤੁਹਾਡਾ ਆਫ਼ਲਾਈਨ ਗਾਈਡ। ਮੈਂ ਲਾਈਵ ਅੰਕੜੇ ਦੱਸ ਸਕਦਾ ਹਾਂ, ਪੇਜ ਖੋਲ੍ਹ ਸਕਦਾ ਹਾਂ ਅਤੇ ਮੋਡ ਜਾਂ ਥੀਮ ਬਦਲ ਸਕਦਾ ਹਾਂ। ਮੈਂ ਸਿਰਫ਼ TAAL ਨਾਲ ਸਬੰਧਤ ਸਵਾਲਾਂ ਦੇ ਜਵਾਬ ਦਿੰਦਾ ਹਾਂ।',
      welcome3: 'ਅੱਜ ਮੈਂ ਤੁਹਾਡੀ ਕੀ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ?',
      refusal:
        'ਮੈਂ ਸਿਰਫ਼ TAAL ਵੈੱਬਸਾਈਟ ਅਤੇ ਇਸ ਦੀਆਂ ਕਾਰਜਪ੍ਰਣਾਲੀਆਂ (ਨੈਵੀਗੇਸ਼ਨ, DPI ਅੰਕੜੇ, ਸਿਮੂਲੇਸ਼ਨ, ਥੀਮ, ਪ੍ਰਾਈਵੇਸੀ ਅਤੇ CSV/API ਡੇਟਾ ਅਪਲੋਡ) ਨਾਲ ਸਬੰਧਤ ਪੇਸ਼ੇਵਰ ਸਹਾਇਤਾ ਦੇ ਸਕਦਾ ਹਾਂ। ਕਿਰਪਾ ਕਰਕੇ TAAL ਬਾਰੇ ਸਵਾਲ ਪੁੱਛੋ।',
      chips: [
        { label: 'ਮੌਜੂਦਾ DPI', q: 'ਮੌਜੂਦਾ DPI ਕੀ ਹੈ?' },
        { label: 'ਸਮੱਸਿਆ ਕੀ ਹੈ', q: 'ਸਮੱਸਿਆ ਪੇਜ ਖੋਲ੍ਹੋ' },
        { label: 'ਗਣਿਤ ਸਮਝੋ', q: 'ਗਣਿਤ ਪੇਜ ਖੋਲ੍ਹੋ' },
        { label: 'ਪੌਲੀਰਿਦਮ ਮੋਡ', q: 'ਪੌਲੀਰਿਦਮ ਚਾਲੂ ਕਰੋ' },
        { label: 'ਡੇਟਾ ਜੋੜੋ', q: 'ਡੇਟਾ ਜੋੜੋ ਪੇਜ ਖੋਲ੍ਹੋ' },
        { label: 'ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ ਲੋਡ', q: 'ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ ਲੋਡ ਦੱਸੋ' },
      ],
      navDone: {
        overview: 'ਓਵਰਵਿਊ (Overview) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ।',
        dpi: 'DPI Dial ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ 60-ਮਿੰਟ ਕੁਰਾਮੋਤੋ ਡਾਇਲ ਅਤੇ ਕਤਾਰ ਗ੍ਰਾਫ਼ ਹਨ।',
        cascade: 'ਕੈਸਕੇਡ (Cascade) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ 90-ਮਿੰਟ ਦੀ ਚੇਨ ਹੈ।',
        twin: 'ਕੋਰੀਡੋਰ ਟਵਿਨ (Corridor Twin) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ ਸੁਰੱਖਿਅਤ ਗਲੀਆਂ ਹਨ।',
        systems: 'ਟ੍ਰਾਂਜ਼ਿਟ ਅਤੇ ਐਨਰਜੀ ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ ਮੈਟਰੋ ਅਤੇ ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ ਮਾਡਲ ਹੈ।',
        places: 'ਦਿੱਲੀ ਸਥਾਨ ਅਤੇ ਗੈਲਰੀ ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ ਸਮਾਰਕ ਅਤੇ ਛਾਂਦਾਰ ਰਸਤੇ ਹਨ।',
        validation: 'ਵੈਲੀਡੇਸ਼ਨ ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ OLS ਰਿਗ੍ਰੇਸ਼ਨ ਅਤੇ ਸਕੋਰਕਾਰਡ ਹੈ।',
        data: '+ ਡੇਟਾ ਜੋੜੋ (Add Data) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਨਵੀਂ ਥਾਂ ਜੋੜੋ ਜਾਂ CSV/API ਅਪਲੋਡ ਕਰੋ।',
        problem: 'ਸਮੱਸਿਆ (The Problem) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ 5-ਪੜਾਅ ਫ਼ਲੋਚਾਰਟ, 6,000 ਵਿਜ਼ਿਟਰ ਤੁਲਨਾ ਅਤੇ 9 ਪੇਸਮੇਕਰ ਹਨ।',
        math: 'ਗਣਿਤ ਕਿਵੇਂ ਕੰਮ ਕਰਦਾ ਹੈ (How Math Works) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਸਾਰੇ ਫ਼ਾਰਮੂਲੇ ਆਸਾਨ ਭਾਸ਼ਾ ਵਿੱਚ।',
      },
      modeSwitched: (m) => `ਸਿਮੂਲੇਸ਼ਨ ਮੋਡ ${m === 'polyrhythm' ? 'ਪੌਲੀਰਿਦਮ (ਵੱਖ-ਵੱਖ ਲਹਿਰਾਂ)' : 'ਯੂਨਿਸਨ (ਇਕੱਠੀ ਭੀੜ)'} ਵਿੱਚ ਬਦਲ ਦਿੱਤਾ ਗਿਆ ਹੈ।`,
      themeSwitched: (t) => `ਥੀਮ ${t} ਵਿੱਚ ਬਦਲ ਦਿੱਤੀ ਗਈ ਹੈ।`,
      about: 'TAAL ਇਕੱਠੀ ਭੀੜ ਦੇ ਸਮੇਂ ਨੂੰ ਮਾਪ ਕੇ ਅਤੇ ਵੱਖ-ਵੱਖ ਲਹਿਰਾਂ ਵਿੱਚ ਵੰਡ ਕੇ ਮੈਟਰੋ, ਈ-ਰਿਕਸ਼ਾ ਅਤੇ ਬਿਜਲੀ ਗ੍ਰਿਡ ਦਾ ਦਬਾਅ ਘਟਾਉਂਦਾ ਹੈ।',
      dpiExplain: (d) =>
        d
          ? `${d.corridor.name} (${d.mode}) ਦਾ ਮੌਜੂਦਾ Window DPI R(t) = ${d.kuramoto_window.r.toFixed(3)}, ਔਸਤ ਸਮਾਂ Ψ = ${d.kuramoto_24h.mean_time} ਅਤੇ ਵੇਰੀਐਂਸ ${d.kuramoto_window.circular_variance.toFixed(3)} ਹੈ।`
          : 'DPI ਕੁਰਾਮੋਤੋ ਪੈਰਾਮੀਟਰ R(t) ∈ [0, 1] ਨਾਲ ਭੀੜ ਦੇ ਇਕੱਠੇ ਹੋਣ ਦੀ ਤੀਬਰਤਾ ਮਾਪਦਾ ਹੈ।',
      queueExplain: (d) =>
        d
          ? `${d.corridor.name}: ਸਭ ਤੋਂ ਵੱਧ ਕਤਾਰ ${Math.round(d.queue.peak_queue)} ਲੋਕ ਅਤੇ ਉਡੀਕ ${d.queue.peak_wait_min} ਮਿੰਟ ਹੈ। ਪੌਲੀਰਿਦਮ ਸਮਰੱਥਾ ਵਾਧਾ +${d.effective_capacity.gain_pct}% ਹੈ।`
          : 'ਕਤਾਰ ਮਾਡਲ ਹਰ ਮਿੰਟ ਉਡੀਕ ਸਮਾਂ ਗਿਣਦਾ ਹੈ।',
      thermalExplain: (d) =>
        d
          ? `${d.cascade.thermal.ambient_temp_c}°C ਉੱਤੇ ${d.cascade.thermal.rated_kva} kVA ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ ਘੱਟ ਕੇ ${d.cascade.thermal.derated_kva} kVA ਰਹਿ ਜਾਂਦਾ ਹੈ। ਲੋਡ ${d.cascade.thermal.load_kva} kVA (${d.cascade.thermal.loading_pct_derated}%) ਹੈ।`
          : 'IEEE C57.91 ਗਰਮੀ ਵਿੱਚ ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ ਸਮਰੱਥਾ ਦੀ ਗਿਣਤੀ ਕਰਦਾ ਹੈ।',
      uploadHelp: '"+ Add Data" ਖੋਲ੍ਹੋ — ਉੱਥੇ ਨਵੀਂ ਥਾਂ ਜੋੜੋ, CSV/JSON ਅਪਲੋਡ ਕਰੋ ਜਾਂ POST /api/ingest/events ਉੱਤੇ ਲਾਈਵ ਡੇਟਾ ਭੇਜੋ।',
      privacyHelp: 'DPDP Act 2023: ਸਿਰਫ਼ ਇਕੱਠਾ ਡੇਟਾ ਵਰਤਿਆ ਜਾਂਦਾ ਹੈ, ਨਿੱਜੀ ਜਾਣਕਾਰੀ ਆਪਣੇ ਆਪ ਹਟਾਈ ਜਾਂਦੀ ਹੈ ਅਤੇ Laplace DP (ε = 0.5) ਉਪਲਬਧ ਹੈ।',
      residentHelp: (d) =>
        d
          ? `ਰੈਜ਼ੀਡੈਂਟ ਸ਼ੀਲਡ ਹੁਣ ${d.resident_shield.auto_veto_triggered ? 'ਵੀਟੋ ਉੱਤੇ ਹੈ' : 'ਸੁਰੱਖਿਅਤ ਹੈ'}। ਅਨੁਮਾਨਿਤ ਸ਼ੋਰ ${d.resident_shield.estimated_noise_db} dB ਹੈ।`
          : 'ਰੈਜ਼ੀਡੈਂਟ ਸ਼ੀਲਡ 55 dB ਤੋਂ ਵੱਧ ਸ਼ੋਰ ਜਾਂ ਓਵਰਲੋਡ ਉੱਤੇ ਆਟੋ-ਵੀਟੋ ਲਗਾਉਂਦਾ ਹੈ।',
      olsHelp: (d) =>
        d && d.regression?.sufficient_data
          ? `OLS ਨਤੀਜਾ: Volume R² = ${d.regression.model_a.r2.toFixed(3)} ਬਨਾਮ Volume + DPI R² = ${d.regression.model_b.r2.toFixed(3)} (+${d.regression.delta_r2.toFixed(3)} ਸੁਧਾਰ)।`
          : 'ਵੈਲੀਡੇਸ਼ਨ ਵਿੱਚ Volume ਅਤੇ Volume + DPI ਮਾਡਲਾਂ ਦੀ ਤੁਲਨਾ ਹੁੰਦੀ ਹੈ।',
      herdingHelp: (d) =>
        d
          ? `ਮੌਜੂਦਾ HHI = ${d.herding.hhi.toFixed(3)} ਅਤੇ ਵੰਨ-ਸੁਵੰਨਤਾ ${(d.herding.normalized_entropy * 100).toFixed(0)}% ਹੈ।`
          : 'ਹਰਡਿੰਗ ਰੋਕਣ ਲਈ HHI ≤ 0.38 ਸੀਮਾ ਹੈ।',
      themesHelp: '4 ਥੀਮ ਉਪਲਬਧ ਹਨ: Civic Navy, Forest Civic Green, Royal Heritage Plum ਅਤੇ Evening Civic Slate।',
      menuHelp: 'ਮੈਂ ਕੋਈ ਵੀ ਪੇਜ ਖੋਲ੍ਹ ਸਕਦਾ ਹਾਂ, ਲਾਈਵ DPI/ਲੋਡ/ਕਤਾਰ ਅੰਕੜੇ ਦੱਸ ਸਕਦਾ ਹਾਂ ਅਤੇ ਮੋਡ ਜਾਂ ਥੀਮ ਬਦਲ ਸਕਦਾ ਹਾਂ।',
      speechLocale: 'pa-IN',
    },
  };

  let lang = 'en';
  let userName = '';
  let started = false;
  let autoSpeak = false;
  let recognition = null;
  let isListening = false;

  try {
    const savedL = localStorage.getItem(LANG_KEY);
    if (savedL && I18N[savedL]) lang = savedL;
    userName = localStorage.getItem(NAME_KEY) || '';
    started = localStorage.getItem(STARTED_KEY) === '1';
  } catch (_) {}

  // ---------------- Build DOM ----------------
  const root = document.createElement('div');
  root.className = 'taal-assistant-root';
  root.setAttribute('data-lang', lang);

  root.innerHTML = `
    <button type="button" class="nikki-fab-wrapper" id="taalFabWrap" aria-label="Open TAAL Digital Assistant">
      <div class="nikki-speech-callout" id="taalCallout">
        <span id="taalCalloutText"></span>
        <span class="nikki-callout-arrow" aria-hidden="true"></span>
      </div>
      <div class="nikki-avatar-outer-ring" id="taalFabRing">
        <img class="nikki-fab-img" src="images/taal-avatar.jpg" alt="TAAL Digital Assistant">
        <span class="nikki-fab-online-dot" aria-hidden="true"></span>
      </div>
    </button>

    <aside class="nikki-drawer" id="taalDrawer" role="dialog" aria-label="TAAL Digital Assistant">
      <!-- STAGE 1: Onboarding Splash -->
      <div class="nikki-splash-view" id="taalSplash">
        <button type="button" class="nikki-splash-min-btn" id="taalSplashMin" title="Minimize" aria-label="Minimize assistant">⌵</button>

        <svg class="nikki-splash-emblem" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle cx="32" cy="32" r="28" stroke="currentColor" stroke-width="2.5" />
          <circle cx="32" cy="32" r="20" stroke="#fef08a" stroke-width="2" />
          <circle cx="32" cy="32" r="4.5" fill="currentColor" />
          <g stroke="currentColor" stroke-width="1.6">
            <line x1="32" y1="12" x2="32" y2="52" />
            <line x1="12" y1="32" x2="52" y2="32" />
            <line x1="18" y1="18" x2="46" y2="46" />
            <line x1="46" y1="18" x2="18" y2="46" />
          </g>
        </svg>

        <div class="nikki-splash-title" id="taalSplashTitle"></div>
        <div class="nikki-splash-sub" id="taalSplashSub"></div>

        <div class="nikki-splash-avatar-wrap">
          <img src="images/taal-avatar.jpg" alt="TAAL Sahayak">
        </div>

        <div class="nikki-step-label" id="taalStep1"></div>
        <div class="nikki-lang-grid" role="group" aria-label="Select language">
          <button type="button" class="nikki-lang-choice" data-lang-pick="en">English</button>
          <button type="button" class="nikki-lang-choice" data-lang-pick="hi">हिन्दी</button>
          <button type="button" class="nikki-lang-choice" data-lang-pick="pa">ਪੰਜਾਬੀ</button>
        </div>

        <div class="nikki-step-label" id="taalStep2"></div>
        <input type="text" class="nikki-name-input" id="taalNameInput" autocomplete="name">
        <button type="button" class="nikki-btn-start" id="taalStartBtn"></button>
      </div>

      <!-- STAGE 2: Active Chat View -->
      <div class="nikki-chat-view" id="taalChatView">
        <div class="nikki-header">
          <div class="nikki-header-left">
            <img class="nikki-header-avatar" src="images/taal-avatar.jpg" alt="TAAL Sahayak">
            <div>
              <div class="nikki-header-title-row">
                <strong id="taalHeaderName"></strong>
                <span class="nikki-header-dot" aria-hidden="true"></span>
              </div>
              <div class="nikki-header-sub" id="taalHeaderSub"></div>
            </div>
          </div>
          <button type="button" class="nikki-menu-btn" id="taalBackToSplash" title="Language & Profile">☰</button>
        </div>

        <div class="nikki-sub-toolbar">
          <div class="nikki-tb-group">
            <button type="button" class="nikki-tb-btn" id="taalProfileBtn">👤 <span id="taalProfileTxt">Profile</span></button>
            <button type="button" class="nikki-tb-btn" id="taalExpandBtn" title="Expand / Restore">⤢</button>
          </div>
          <div class="nikki-tb-group">
            <select class="nikki-tb-lang" id="taalLangSelect" aria-label="Change language">
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
              <option value="pa">ਪੰਜਾਬੀ</option>
            </select>
            <button type="button" class="nikki-tb-btn" id="taalVoiceBtn" title="Toggle auto voice replies">🔊</button>
            <button type="button" class="nikki-tb-btn" id="taalClearBtn" title="Clear chat">🗑</button>
            <button type="button" class="nikki-tb-btn" id="taalMinBtn" title="Minimize">🗕</button>
          </div>
        </div>

        <div class="nikki-messages-area" id="taalMessages" aria-live="polite"></div>

        <form class="nikki-input-bar" id="taalChatForm">
          <input type="text" class="nikki-input" id="taalInput" autocomplete="off">
          <button type="button" class="nikki-btn-mic" id="taalMicBtn" title="Voice input" aria-label="Voice input">🎙️</button>
          <button type="submit" class="nikki-btn-send" title="Send" aria-label="Send message">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"></path>
            </svg>
          </button>
        </form>
      </div>
    </aside>
  `;

  document.body.appendChild(root);
  document.getElementById('toast')?.classList.add('taal-toast-shift');

  const fabWrap = root.querySelector('#taalFabWrap');
  const fabRing = root.querySelector('#taalFabRing');
  const drawer = root.querySelector('#taalDrawer');
  const splashView = root.querySelector('#taalSplash');
  const chatView = root.querySelector('#taalChatView');
  const msgsEl = root.querySelector('#taalMessages');
  const inputEl = root.querySelector('#taalInput');
  const nameInput = root.querySelector('#taalNameInput');
  const langSelect = root.querySelector('#taalLangSelect');
  const voiceBtn = root.querySelector('#taalVoiceBtn');
  const micBtn = root.querySelector('#taalMicBtn');

  nameInput.value = userName;

  function nowTime() {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  // ---------------- Smart Voice Output (TTS with Punjabi fallback) ----------------
  function speakText(text) {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const want = I18N[lang].speechLocale.toLowerCase();

      let chosen =
        voices.find((v) => v.lang.toLowerCase() === want) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(lang));

      // Graceful Indo-Aryan voice fallback when OS lacks a Punjabi TTS voice pack
      if (!chosen && lang === 'pa') {
        chosen = voices.find((v) => v.lang.toLowerCase().startsWith('hi'));
      }
      if (chosen) {
        utter.voice = chosen;
        utter.lang = chosen.lang;
      } else {
        utter.lang = I18N[lang].speechLocale;
      }
      utter.rate = 0.96;
      utter.onstart = () => fabRing.classList.add('speaking');
      utter.onend = () => fabRing.classList.remove('speaking');
      utter.onerror = () => fabRing.classList.remove('speaking');
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  // ---------------- Sync All Localized Labels ----------------
  function syncUI() {
    const t = I18N[lang];
    root.setAttribute('data-lang', lang);
    root.querySelector('#taalCalloutText').textContent = t.callout;
    root.querySelector('#taalSplashTitle').textContent = t.splashTitle;
    root.querySelector('#taalSplashSub').textContent = t.splashSub;
    root.querySelector('#taalStep1').textContent = t.step1;
    root.querySelector('#taalStep2').textContent = t.step2;
    nameInput.placeholder = t.namePlaceholder;
    root.querySelector('#taalStartBtn').textContent = t.startBtn;
    root.querySelector('#taalHeaderName').textContent = t.headerName;
    root.querySelector('#taalHeaderSub').textContent = t.headerSub;
    root.querySelector('#taalProfileTxt').textContent = t.profileBtn;
    inputEl.placeholder = t.inputPlaceholder;
    langSelect.value = lang;
    voiceBtn.classList.toggle('active-voice', autoSpeak);

    root.querySelectorAll('[data-lang-pick]').forEach((b) => {
      b.classList.toggle('active', b.dataset.langPick === lang);
    });
  }

  // ---------------- Message Renderers (Exact Nikki Bubble Orientation) ----------------
  function addBotBubble(text, { chips = null, isRefusal = false, allowSpeak = true } = {}) {
    const row = document.createElement('div');
    row.className = 'nikki-bot-row';

    const bubble = document.createElement('div');
    bubble.className = `nikki-bot-bubble${isRefusal ? ' refusal' : ''}`;

    const p = document.createElement('div');
    p.textContent = text;
    bubble.appendChild(p);

    if (chips && chips.length) {
      const cw = document.createElement('div');
      cw.className = 'nikki-chip-wrap';
      chips.forEach((c) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nikki-chip';
        btn.textContent = c.label;
        btn.addEventListener('click', () => handleQuery(c.q));
        cw.appendChild(btn);
      });
      bubble.appendChild(cw);
    }

    const meta = document.createElement('div');
    meta.className = 'nikki-bubble-meta';
    const timeSpan = document.createElement('span');
    timeSpan.textContent = nowTime();
    meta.appendChild(timeSpan);

    if ('speechSynthesis' in window) {
      const sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = 'nikki-listen-link';
      sBtn.textContent = `🔊 ${I18N[lang].listenLabel}`;
      sBtn.addEventListener('click', () => speakText(text));
      meta.appendChild(sBtn);
    }
    bubble.appendChild(meta);

    const av = document.createElement('img');
    av.className = 'nikki-bubble-avatar';
    av.src = 'images/taal-avatar.jpg';
    av.alt = 'TAAL Sahayak';

    row.appendChild(bubble);
    row.appendChild(av);
    msgsEl.appendChild(row);
    msgsEl.scrollTop = msgsEl.scrollHeight;

    if (autoSpeak && allowSpeak) speakText(text);
  }

  function addUserBubble(text) {
    const row = document.createElement('div');
    row.className = 'nikki-user-row';
    const body = document.createElement('div');
    body.textContent = text;
    const tm = document.createElement('span');
    tm.className = 'nikki-user-time';
    tm.textContent = nowTime();
    row.appendChild(body);
    row.appendChild(tm);
    msgsEl.appendChild(row);
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  function renderWelcomeBubbles() {
    msgsEl.innerHTML = '';
    const t = I18N[lang];
    addBotBubble(t.welcome1(userName), { allowSpeak: false });
    addBotBubble(t.welcome2, { allowSpeak: false });
    addBotBubble(t.welcome3, { chips: t.chips, allowSpeak: false });
  }

  // ---------------- Strict TAAL-Only Local Intent Router (EN / HI / PA) ----------------
  function matchesTerm(text, term) {
    if (/^[a-z0-9\s\-&()²\.\/]+$/i.test(term)) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(text);
    }
    return text.includes(term);
  }

  function hasAny(text, list) {
    return list.some((w) => matchesTerm(text, w));
  }

  function processQuery(raw) {
    const q = raw.trim().toLowerCase();
    const t = I18N[lang];
    const api = window.TAAL_API || {};
    const live = typeof api.getAnalysis === 'function' ? api.getAnalysis() : null;

    if (/^(hi|hello|hey|namaste|namaskaar|sat sri akal|help|menu)\b/.test(q) || hasAny(q, ['नमस्ते', 'नमस्कार', 'ਮਦਦ', 'मदद', 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ', 'ki kar', 'kya kar'])) {
      return { text: t.menuHelp, refusal: false };
    }

    if (hasAny(q, ['current state', 'current status', 'active node', 'this page', 'what am i seeing', 'live status', 'abhi kya'])) {
      const appSt = window.TAAL_STATE || {};
      const twSt = window.TAAL_TWIN_STATE || {};
      const tab = appSt.activeTab || 'overview';
      const corr = appSt.activeCorridorId || 'chandni-chowk-red-fort';
      const tick = typeof twSt.tickIdx === 'number' ? twSt.tickIdx : 0;
      const node = twSt.selectedNode || 'main_gate';
      const rTxt = live ? live.kuramoto_window.r.toFixed(2) : '—';
      return {
        text: `Active view: ${tab.toUpperCase()} | Corridor: ${corr} | Mode: ${appSt.mode || 'unison'} | Window DPI R₁=${rTxt} | Twin Clock: T+${tick} min | Selected node: ${node} (research simulation).`,
        refusal: false,
      };
    }

    const navIntent = hasAny(q, ['open', 'go to', 'show', 'navigate', 'take me', 'खोलो', 'खोल', 'दिखाओ', 'ਖੋਲ੍ਹੋ', 'ਖੋਲੋ', 'ਦਿਖਾਓ', 'kholo', 'khol', 'dikhao', 'page', 'tab']);

    if (hasAny(q, ['the problem', 'e-rickshaw jam', 'metro jam', 'rickshaw jam', 'samasya', 'समस्या', 'ਸਮੱਸਿਆ', 'ਮੁੱਦਾ']) || (navIntent && hasAny(q, ['problem', 'story', 'jam']))) {
      api.goToTab?.('problem');
      return { text: t.navDone.problem, refusal: false };
    }
    if (hasAny(q, ['how math works', 'explain math', 'all formulas', 'formulas', 'glossary', 'ganit', 'hisab', 'गणित', 'ਗਣਿਤ', 'ਫ਼ਾਰਮੂਲੇ']) || (navIntent && hasAny(q, ['math', 'formula', 'calculations']))) {
      api.goToTab?.('math');
      return { text: t.navDone.math, refusal: false };
    }
    if (hasAny(q, ['add data', 'custom place', 'new place', 'new street', 'data studio', 'डेटा जोड़ें', 'नई जगह', 'ਡੇਟਾ ਜੋੜੋ', 'ਨਵੀਂ ਥਾਂ', 'data jodo'])) {
      if (hasAny(q, ['how', 'कैसे', 'ਕਿਵੇਂ', 'format', 'template', 'column']) && !navIntent) return { text: t.uploadHelp, refusal: false };
      api.goToTab?.('data');
      return { text: t.navDone.data, refusal: false };
    }
    if (hasAny(q, ['dpi dial', 'observatory', 'kuramoto dial', 'डीपीआई डायल', 'ਡੀਪੀਆਈ ਡਾਇਲ']) || (navIntent && hasAny(q, ['dpi', 'dial', 'clock']))) {
      api.goToTab?.('dpi');
      return { text: t.navDone.dpi, refusal: false };
    }
    if (hasAny(q, ['corridor twin', 'digital twin', 'ਟਵਿਨ', 'ट्विन']) || (navIntent && hasAny(q, ['twin']))) {
      api.goToTab?.('twin');
      return { text: t.navDone.twin, refusal: false };
    }
    if (hasAny(q, ['cascade', 'lag map', 'कैस्केड', 'ਕੈਸਕੇਡ'])) {
      api.goToTab?.('cascade');
      return { text: t.navDone.cascade, refusal: false };
    }
    if (hasAny(q, ['transit & energy', 'transit and energy', 'metro page', 'energy page', 'ट्रांजिट', 'ट्रांज़िट', 'ਟ੍ਰਾਂਜ਼ਿਟ', 'ਐਨਰਜੀ'])) {
      api.goToTab?.('systems');
      return { text: t.navDone.systems, refusal: false };
    }
    if (hasAny(q, ['places', 'gallery', 'monuments', 'visitors', 'mohalla', 'twin moments', 'cool corridor', 'merchant', 'मोहल्ला', 'ਮੋਹੱਲਾ', 'ਗੈਲਰੀ', 'गैलरी'])) {
      api.goToTab?.('places');
      return { text: t.navDone.places, refusal: false };
    }
    if (hasAny(q, ['validation page', 'scorecard', 'prior art', 'comparison matrix', 'वैलिडेशन', 'ਵੈਲੀਡੇਸ਼ਨ'])) {
      api.goToTab?.('validation');
      return { text: t.navDone.validation, refusal: false };
    }
    if (hasAny(q, ['overview', 'home', 'main page', 'dashboard', 'ओवरव्यू', 'ਓਵਰਵਿਊ'])) {
      api.goToTab?.('overview');
      return { text: t.navDone.overview, refusal: false };
    }

    if (hasAny(q, ['polyrhythm', 'पॉलीरिद्म', 'ਪੌਲੀਰਿਦਮ', 'stagger']) && hasAny(q, ['switch', 'turn on', 'enable', 'mode', 'activate', 'चालू', 'बदल', 'ਚਾਲੂ', 'ਬਦਲ', 'chalu', 'badlo', 'karo', 'on'])) {
      api.setMode?.('polyrhythm');
      return { text: t.modeSwitched('polyrhythm'), refusal: false };
    }
    if (hasAny(q, ['unison', 'यूनिसन', 'ਯੂਨਿਸਨ', 'baseline']) && hasAny(q, ['switch', 'turn on', 'enable', 'mode', 'activate', 'चालू', 'बदल', 'ਚਾਲੂ', 'ਬਦਲ', 'chalu', 'badlo', 'karo', 'on'])) {
      api.setMode?.('unison');
      return { text: t.modeSwitched('unison'), refusal: false };
    }

    if (hasAny(q, ['civic navy', 'navy', 'default theme', 'classic'])) { api.setTheme?.('nic-classic'); return { text: t.themeSwitched('Civic Navy & Saffron'), refusal: false }; }
    if (hasAny(q, ['forest', 'green theme', 'forest civic'])) { api.setTheme?.('forest-civic'); return { text: t.themeSwitched('Forest Civic Green'), refusal: false }; }
    if (hasAny(q, ['plum', 'royal plum', 'heritage plum', 'purple theme'])) { api.setTheme?.('royal-plum'); return { text: t.themeSwitched('Royal Heritage Plum'), refusal: false }; }
    if (hasAny(q, ['slate', 'evening', 'dark mode', 'midnight'])) { api.setTheme?.('midnight-gov'); return { text: t.themeSwitched('Evening Civic Slate'), refusal: false }; }
    if (hasAny(q, ['theme', 'color', 'colour', 'थीम', 'ਥੀਮ', 'ਰੰਗ', 'रंग'])) { return { text: t.themesHelp, refusal: false }; }

    if (hasAny(q, ['dpi', 'kuramoto', 'phase', 'coherence', 'r(t)', 'psi', 'ਡੀਪੀਆਈ', 'डीपीआई'])) { return { text: t.dpiExplain(live), refusal: false }; }
    if (hasAny(q, ['queue', 'wait', 'gate', 'capacity', 'crowd', 'bheed', 'qatar', 'लाइन', 'इंतजार', 'इंतज़ार', 'भीड़', 'ਕਤਾਰ', 'ਉਡੀਕ', 'ਭੀੜ'])) { return { text: t.queueExplain(live), refusal: false }; }
    if (hasAny(q, ['transformer', 'feeder', 'thermal', 'kva', 'derat', 'hotspot', 'aging', 'bess', 'vpp', 'battery', 'bijli', 'ट्रांसफॉर्मर', 'ट्रांसफ़ॉर्मर', 'लोड', 'ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ', 'ਲੋਡ', 'ਬਿਜਲੀ', 'बिजली'])) { return { text: t.thermalExplain(live), refusal: false }; }
    if (hasAny(q, ['csv', 'json', 'upload', 'api', 'ingest', 'sensor', 'esp32', 'अपलोड', 'ਅਪਲੋਡ'])) { return { text: t.uploadHelp, refusal: false }; }
    if (hasAny(q, ['privacy', 'dpdp', 'pii', 'laplace', 'epsilon', 'प्राइवेसी', 'ਪ੍ਰਾਈਵੇਸੀ'])) { return { text: t.privacyHelp, refusal: false }; }
    if (hasAny(q, ['resident', 'shield', 'veto', 'noise', 'mohalla council', 'ballimaran', 'dariba', 'शील्ड', 'वीटो', 'शोर', 'ਸ਼ੀਲਡ', 'ਵੀਟੋ', 'ਸ਼ੋਰ'])) { return { text: t.residentHelp(live), refusal: false }; }
    if (hasAny(q, ['ols', 'regression', 'r2', 'r²', 'rmse', 'aic', 'hypothesis', 'रिग्रेशन', 'ਰਿਗ੍ਰੇਸ਼ਨ'])) { return { text: t.olsHelp(live), refusal: false }; }
    if (hasAny(q, ['herd', 'hhi', 'entropy', 'lottery', 'हर्डिंग', 'ਹਰਡਿੰਗ', 'ਲੌਟਰੀ'])) { return { text: t.herdingHelp(live), refusal: false }; }
    if (hasAny(q, ['what is taal', 'about taal', 'taal', 'red fort', 'chandni chowk', 'akshardham', 'india gate', 'ताल क्या', 'ਤਾਅਲ ਕੀ'])) { return { text: t.about, refusal: false }; }

    return { text: t.refusal, refusal: true };
  }

  function handleQuery(text) {
    const clean = text.trim();
    if (!clean) return;
    addUserBubble(clean);
    inputEl.value = '';
    const reply = processQuery(clean);
    setTimeout(() => addBotBubble(reply.text, { isRefusal: reply.refusal }), 160);
  }

  // ---------------- Drawer Stage Management ----------------
  function openDrawer() {
    fabWrap.classList.add('hidden');
    drawer.classList.add('open');
    if (started) {
      splashView.classList.add('hidden');
      chatView.classList.add('open');
      if (!msgsEl.children.length) renderWelcomeBubbles();
      setTimeout(() => inputEl.focus(), 140);
    } else {
      splashView.classList.remove('hidden');
      chatView.classList.remove('open');
    }
  }

  function closeDrawer() {
    drawer.classList.remove('open');
    fabWrap.classList.remove('hidden');
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  function showSplash() {
    splashView.classList.remove('hidden');
    chatView.classList.remove('open');
  }

  function enterChat() {
    userName = nameInput.value.trim();
    started = true;
    try {
      localStorage.setItem(LANG_KEY, lang);
      localStorage.setItem(NAME_KEY, userName);
      localStorage.setItem(STARTED_KEY, '1');
    } catch (_) {}
    splashView.classList.add('hidden');
    chatView.classList.add('open');
    syncUI();
    renderWelcomeBubbles();
    setTimeout(() => inputEl.focus(), 140);
  }

  // ---------------- Voice Input (STT) ----------------
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  function toggleMic() {
    if (!SpeechRec) {
      addBotBubble(I18N[lang].micUnsupported, { isRefusal: true, allowSpeak: false });
      return;
    }
    if (isListening && recognition) {
      recognition.stop();
      return;
    }
    try {
      recognition = new SpeechRec();
      recognition.lang = I18N[lang].speechLocale;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => {
        isListening = true;
        micBtn.classList.add('listening');
        inputEl.placeholder = I18N[lang].listening;
      };
      recognition.onresult = (ev) => {
        let finalStr = '', interimStr = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const piece = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) finalStr += piece;
          else interimStr += piece;
        }
        inputEl.value = (finalStr || interimStr).trim();
        if (finalStr.trim()) handleQuery(finalStr.trim());
      };
      recognition.onerror = () => {
        isListening = false;
        micBtn.classList.remove('listening');
        inputEl.placeholder = I18N[lang].inputPlaceholder;
      };
      recognition.onend = () => {
        isListening = false;
        micBtn.classList.remove('listening');
        inputEl.placeholder = I18N[lang].inputPlaceholder;
      };
      recognition.start();
    } catch (_) {
      addBotBubble(I18N[lang].micUnsupported, { isRefusal: true, allowSpeak: false });
    }
  }

  // ---------------- Event Bindings ----------------
  fabWrap.addEventListener('click', openDrawer);
  root.querySelector('#taalSplashMin').addEventListener('click', closeDrawer);
  root.querySelector('#taalMinBtn').addEventListener('click', closeDrawer);
  root.querySelector('#taalStartBtn').addEventListener('click', enterChat);
  root.querySelector('#taalBackToSplash').addEventListener('click', showSplash);
  root.querySelector('#taalProfileBtn').addEventListener('click', showSplash);
  root.querySelector('#taalExpandBtn').addEventListener('click', () => drawer.classList.toggle('maximized'));
  root.querySelector('#taalClearBtn').addEventListener('click', renderWelcomeBubbles);
  micBtn.addEventListener('click', toggleMic);

  voiceBtn.addEventListener('click', () => {
    autoSpeak = !autoSpeak;
    voiceBtn.classList.toggle('active-voice', autoSpeak);
    if (!autoSpeak && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  });

  root.querySelectorAll('[data-lang-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      lang = btn.dataset.langPick;
      try { localStorage.setItem(LANG_KEY, lang); } catch (_) {}
      syncUI();
    });
  });

  langSelect.addEventListener('change', () => {
    lang = langSelect.value;
    try { localStorage.setItem(LANG_KEY, lang); } catch (_) {}
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    syncUI();
    renderWelcomeBubbles();
  });

  root.querySelector('#taalChatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    handleQuery(inputEl.value);
  });

  syncUI();
})();
