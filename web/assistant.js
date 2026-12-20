// TAAL Offline Trilingual Voice-Assisted Help Chatbot
// Strictly scoped to the TAAL website and its functionalities. Zero external APIs.
(function () {
  const LANG_KEY = 'taal_assistant_lang';

  const I18N = {
    en: {
      fab: 'TAAL Help',
      title: 'TAAL Assistant',
      subtitle: 'Offline · Site & Guide Only',
      scope: 'TAAL-only',
      placeholder: 'Ask about TAAL or say "Open Add Data"…',
      speakLabel: 'Listen',
      listening: 'Listening…',
      micUnsupported: 'Voice input is not supported in this browser. Please type your question.',
      voiceOn: 'Auto-voice ON',
      voiceOff: 'Auto-voice OFF',
      greeting:
        'Hello! I am the TAAL Help Assistant. I can answer questions about TAAL features, live metrics, and help you navigate pages, switch modes, or change themes. I only answer TAAL-related queries.',
      refusal:
        'I can only provide professional assistance related to the TAAL website and its functionalities (navigation, DPI metrics, simulations, themes, privacy, and custom data upload). Please ask a question about TAAL.',
      chips: [
        { label: 'Current DPI', q: 'What is the current DPI?' },
        { label: 'Polyrhythm Mode', q: 'Switch to Polyrhythm' },
        { label: 'Open Add Data', q: 'Open Add Data' },
        { label: 'Transformer Load', q: 'Check transformer load' },
        { label: 'How to upload CSV', q: 'How do I upload a CSV file?' },
      ],
      navDone: {
        overview: 'Navigated to Overview — showing active monument banner, live KPIs, and module directory.',
        dpi: 'Navigated to DPI Dial — showing the 60-minute Kuramoto Observatory, live sliders, and queue chart.',
        cascade: 'Navigated to Cascade — showing the 90-minute lag propagation chain from event exit to feeder peak.',
        twin: 'Navigated to Corridor Twin — showing live node statuses and protected residential mohalla lanes.',
        systems: 'Navigated to Transit & Energy — showing dual-station balance, IEEE C57.91 thermal physics, and swap VPP.',
        places: 'Navigated to Places — showing the Delhi monument gallery, Twin Moments, cool corridors, and merchant boosters.',
        validation: 'Navigated to Validation — showing the live OLS Sync-vs-Volume regression and corridor scorecard.',
        data: 'Navigated to + Add Data — you can create a custom street/place, upload CSV/JSON, or push live API batches.',
        problem: 'Navigated to The Problem — showing the e-rickshaw × Metro × grid jam story, 6,000-visitor comparison bars, and 9 Delhi pacemakers.',
        math: 'Navigated to How Math Works — showing every TAAL formula in plain English, interactive DPI/HHI demos, and the glossary.',
      },
      modeSwitched: (m) => `Switched simulation mode to ${m === 'polyrhythm' ? 'Polyrhythm (staggered waves)' : 'Unison (baseline surge)'}. All live metrics are recalculating now.`,
      themeSwitched: (t) => `Switched visual theme to ${t}.`,
      about:
        'TAAL ("Turning Delhi’s Unison into Polyrhythm") measures, forecasts, and breaks up synchronized visitor surges across coupled transport and energy systems — without herding, spoiled trips, or shifting costs onto residents.',
      dpiExplain: (d) =>
        d
          ? `Current Window DPI R(t) for ${d.corridor.name} (${d.mode}) is ${d.kuramoto_window.r.toFixed(3)} with mean phase time Ψ = ${d.kuramoto_24h.mean_time} and circular variance ${(d.kuramoto_window.circular_variance).toFixed(3)}. Higher R means tighter lockstep crowding; Polyrhythm spreads waves to lower R.`
          : 'The Decision-Phase Index (DPI) uses the Kuramoto order parameter R(t) ∈ [0, 1] to measure how synchronized visitor decisions are in time.',
      queueExplain: (d) =>
        d
          ? `For ${d.corridor.name} (${d.mode}): peak inflow is ${d.queue.peak_inflow_per_min}/min vs gate capacity ${d.corridor.gate_capacity_per_min}/min. Peak queue is ${Math.round(d.queue.peak_queue)} people with ${d.queue.peak_wait_min} min wait. Effective capacity gain in Polyrhythm is +${d.effective_capacity.gain_pct}%.`
          : 'Queue trajectory uses discrete-minute simulation Q(t) = max(0, Q(t−1) + a(t) − C) and binary search to compute real effective capacity gain.',
      thermalExplain: (d) =>
        d
          ? `At ${d.cascade.thermal.ambient_temp_c}°C ambient, the ${d.cascade.thermal.rated_kva} kVA feeder derates to ${d.cascade.thermal.derated_kva} kVA (-${d.cascade.thermal.derating_pct}%). Peak load is ${d.cascade.thermal.load_kva} kVA (${d.cascade.thermal.loading_pct_derated}%), hot-spot ${d.cascade.thermal.hot_spot_temp_c}°C, insulation aging ${d.cascade.thermal.aging_factor}×.`
          : 'TAAL models IEEE C57.91 transformer thermal derating under extreme Delhi summer heat (45°C+) and Arrhenius insulation aging.',
      uploadHelp:
        'Open "+ Add Data" from the top navbar. You can: (1) create a custom place/street form, (2) upload a CSV/JSON with columns timestamp, node, event_type, count (or download the template), or (3) send live JSON batches to POST /api/ingest/events.',
      privacyHelp:
        'TAAL follows DPDP Act 2023 privacy by design: aggregate-only telemetry, zero PII storage, automatic stripping of fields like name, phone, email, Aadhaar, and IP on upload, plus optional Laplace Differential Privacy (ε = 0.5).',
      residentHelp: (d) =>
        d
          ? `Resident Shield is ${d.resident_shield.auto_veto_triggered ? 'actively VETOING' : 'CLEAR'}. Estimated noise is ${d.resident_shield.estimated_noise_db} dB (limit 55 dB) and burden delta is ${d.resident_shield.burden_delta}. Protected lanes stay shielded from spillover.`
          : 'Resident Shield applies hard auto-vetos if residential lane noise exceeds 55 dB, curfew (22:00–06:00) applies, or feeders risk overload.',
      olsHelp: (d) =>
        d && d.regression?.sufficient_data
          ? `Sync-vs-Volume OLS test: Model A (Volume only) R² = ${d.regression.model_a.r2.toFixed(3)} vs Model B (Volume + DPI) R² = ${d.regression.model_b.r2.toFixed(3)} (+${d.regression.delta_r2.toFixed(3)} R², ${d.regression.rmse_reduction_pct}% lower RMSE).`
          : 'Validation compares Model A (Stress ~ Volume) against Model B (Stress ~ Volume + DPI) using real OLS regression.',
      herdingHelp: (d) =>
        d
          ? `Current Herding Index (HHI) is ${d.herding.hhi.toFixed(3)} (${d.herding.herding_risk ? 'Risk above 0.38' : 'Healthy diversity'}). Normalized entropy is ${(d.herding.normalized_entropy * 100).toFixed(0)}%.`
          : 'TAAL prevents recommendation herding using quota-based lottery alternatives, a diversity floor, and an HHI monitor (kill-switch above 0.38).',
      themesHelp:
        'TAAL has 4 civic portal themes in the top bar: Civic Navy & Saffron (default), Forest Civic Green, Royal Heritage Plum, and Evening Civic Slate. Ask me to switch to any of them!',
      menuHelp:
        'I can help you with: navigation (Overview, Cascade, Transit & Energy, Visitors & Mohalla, Validation, Add Data), live metrics (DPI, wait time, transformer load, OLS, HHI), mode switching (Unison / Polyrhythm), themes, privacy, and CSV/API ingestion.',
      speechLocale: 'en-IN',
    },
    hi: {
      fab: 'TAAL सहायता',
      title: 'TAAL सहायक',
      subtitle: 'ऑफ़लाइन · केवल वेबसाइट मार्गदर्शन',
      scope: 'केवल TAAL',
      placeholder: 'TAAL के बारे में पूछें या बोलें…',
      speakLabel: 'सुनें',
      listening: 'सुन रहा हूँ…',
      micUnsupported: 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है। कृपया टाइप करें।',
      voiceOn: 'ऑटो-आवाज़ चालू',
      voiceOff: 'ऑटो-आवाज़ बंद',
      greeting:
        'नमस्ते! मैं TAAL सहायता सहायक हूँ। मैं इस वेबसाइट की सभी सुविधाओं, लाइव आँकड़ों, पेज नेविगेशन, मोड और थीम से जुड़े प्रश्नों का उत्तर दे सकता हूँ। मैं केवल TAAL से संबंधित प्रश्नों का ही उत्तर देता हूँ।',
      refusal:
        'मैं केवल TAAL वेबसाइट और इसकी कार्यप्रणाली (नेविगेशन, DPI आँकड़े, सिमुलेशन, थीम, प्राइवेसी और CSV/API डेटा अपलोड) से संबंधित पेशेवर सहायता दे सकता हूँ। कृपया TAAL से जुड़ा प्रश्न पूछें।',
      chips: [
        { label: 'वर्तमान DPI', q: 'वर्तमान DPI क्या है?' },
        { label: 'पॉलीरिद्म मोड', q: 'पॉलीरिद्म चालू करो' },
        { label: 'डेटा जोड़ें पेज', q: 'डेटा जोड़ें पेज खोलो' },
        { label: 'ट्रांसफ़ॉर्मर लोड', q: 'ट्रांसफ़ॉर्मर लोड बताओ' },
        { label: 'CSV अपलोड कैसे करें', q: 'CSV अपलोड कैसे करें?' },
      ],
      navDone: {
        overview: 'ओवरव्यू (Overview) पेज खुल गया है — यहाँ मुख्य स्मारक बैनर, लाइव KPI और सभी मॉड्यूल हैं।',
        dpi: 'DPI Dial पेज खुल गया है — यहाँ 60-मिनट कुरामोतो डायल, लाइव स्लाइडर और क्यू ग्राफ़ हैं।',
        cascade: 'कैस्केड (Cascade) पेज खुल गया है — यहाँ 90-मिनट की देरी श्रृंखला दिखती है।',
        twin: 'कॉरिडोर ट्विन (Corridor Twin) पेज खुल गया है — यहाँ नोड स्थिति और सुरक्षित आवासीय गलियाँ हैं।',
        systems: 'ट्रांज़िट और एनर्जी पेज खुल गया है — यहाँ मेट्रो, ट्रांसफ़ॉर्मर थर्मल मॉडल और बैटरी स्वैप VPP हैं।',
        places: 'दिल्ली स्थान (Places) पेज खुल गया है — यहाँ स्मारक गैलरी, छायादार रास्ते और लोकल व्यापारी क्रेडिट हैं।',
        validation: 'वैलिडेशन (Validation) पेज खुल गया है — यहाँ OLS रिग्रेशन और लाइव स्कोरकार्ड है।',
        data: '+ डेटा जोड़ें (Add Data) पेज खुल गया है — यहाँ आप नई जगह जोड़ सकते हैं, CSV/JSON अपलोड कर सकते हैं या API डेटा भेज सकते हैं।',
        problem: 'समस्या (The Problem) पेज खुल गया है — यहाँ ई-रिक्शा, मेट्रो और ग्रिड जाम की पूरी कहानी और 9 पेसमेकर हैं।',
        math: 'गणित कैसे काम करता है (How Math Works) पेज खुल गया है — यहाँ सभी फ़ॉर्मूले आसान भाषा और लाइव उदाहरणों के साथ हैं।',
      },
      modeSwitched: (m) => `सिमुलेशन मोड ${m === 'polyrhythm' ? 'पॉलीरिद्म (चरणबद्ध लहरें)' : 'यूनिसन (एकसाथ भीड़)'} में बदल दिया गया है। सभी आँकड़े अपडेट हो रहे हैं।`,
      themeSwitched: (t) => `थीम ${t} में बदल दी गई है।`,
      about:
        'TAAL परिवहन और ऊर्जा प्रणालियों में एकसाथ आने वाली भीड़ (सिंक्रोनस निर्णयों) को मापता है, पूर्वानुमान लगाता है और बिना किसी परेशानी या निवासियों पर बोझ डाले उसे चरणबद्ध (Polyrhythm) करता है।',
      dpiExplain: (d) =>
        d
          ? `${d.corridor.name} (${d.mode}) का वर्तमान Window DPI R(t) = ${d.kuramoto_window.r.toFixed(3)}, औसत समय Ψ = ${d.kuramoto_24h.mean_time} और वेरियंस ${d.kuramoto_window.circular_variance.toFixed(3)} है।`
          : 'DPI (Decision-Phase Index) कुरामोतो पैरामीटर R(t) ∈ [0, 1] से भीड़ की एकरूपता मापता है।',
      queueExplain: (d) =>
        d
          ? `${d.corridor.name} में पीक इनफ़्लो ${d.queue.peak_inflow_per_min}/मिनट है, अधिकतम लाइन ${Math.round(d.queue.peak_queue)} लोग और इंतज़ार ${d.queue.peak_wait_min} मिनट है। पॉलीरिद्म से क्षमता +${d.effective_capacity.gain_pct}% बढ़ती है।`
          : 'क्यू मॉडल हर मिनट भीड़ की कतार और प्रभावी क्षमता लाभ की गणना करता है।',
      thermalExplain: (d) =>
        d
          ? `${d.cascade.thermal.ambient_temp_c}°C तापमान पर ${d.cascade.thermal.rated_kva} kVA ट्रांसफ़ॉर्मर की क्षमता घटकर ${d.cascade.thermal.derated_kva} kVA रह जाती है। पीक लोड ${d.cascade.thermal.load_kva} kVA (${d.cascade.thermal.loading_pct_derated}%) और हॉट-स्पॉट ${d.cascade.thermal.hot_spot_temp_c}°C है।`
          : 'TAAL दिल्ली की गर्मी में IEEE C57.91 के अनुसार ट्रांसफ़ॉर्मर क्षमता में गिरावट की गणना करता है।',
      uploadHelp:
        'ऊपर नेविगेशन बार से "+ Add Data" खोलें। वहाँ आप नई जगह/सड़क जोड़ सकते हैं, CSV/JSON फ़ाइल अपलोड कर सकते हैं या POST /api/ingest/events पर लाइव डेटा भेज सकते हैं।',
      privacyHelp:
        'TAAL DPDP Act 2023 का पालन करता है: केवल समग्र डेटा लिया जाता है, नाम/फ़ोन/ईमेल/आधार जैसी PII जानकारी अपने आप हट जाती है और वैकल्पिक Laplace DP (ε = 0.5) उपलब्ध है।',
      residentHelp: (d) =>
        d
          ? `रेज़िडेंट शील्ड अभी ${d.resident_shield.auto_veto_triggered ? 'वीटो (VETO) में है' : 'सुरक्षित है'}। अनुमानित शोर ${d.resident_shield.estimated_noise_db} dB है (सीमा 55 dB)।`
          : 'रेज़िडेंट शील्ड शोर 55 dB से अधिक होने, कर्फ़्यू या ओवरलोड पर आवासीय गलियों की सुरक्षा के लिए ऑटो-वीटो लगाता है।',
      olsHelp: (d) =>
        d && d.regression?.sufficient_data
          ? `OLS परीक्षण: केवल वॉल्यूम मॉडल R² = ${d.regression.model_a.r2.toFixed(3)} और वॉल्यूम + DPI मॉडल R² = ${d.regression.model_b.r2.toFixed(3)} (+${d.regression.delta_r2.toFixed(3)} सुधार)।`
          : 'वैलिडेशन पेज पर वॉल्यूम-ओनली और वॉल्यूम+DPI मॉडल की तुलना दिखाई जाती है।',
      herdingHelp: (d) =>
        d
          ? `वर्तमान हर्डिंग इंडेक्स (HHI) = ${d.herding.hhi.toFixed(3)} और डाइवर्सिटी एन्ट्रॉपी ${(d.herding.normalized_entropy * 100).toFixed(0)}% है।`
          : 'हर्डिंग रोकने के लिए कोटा लॉटरी और HHI निगरानी (0.38 सीमा) उपयोग होती है।',
      themesHelp:
        'इस पोर्टल में 4 थीम हैं: Civic Navy (डिफ़ॉल्ट), Forest Civic Green, Royal Heritage Plum और Evening Civic Slate। आप मुझसे कहकर भी थीम बदल सकते हैं।',
      menuHelp:
        'मैं पेज नेविगेशन, लाइव DPI, इंतज़ार समय, ट्रांसफ़ॉर्मर लोड, OLS वैलिडेशन, प्राइवेसी, मोड और थीम बदलने तथा डेटा अपलोड की जानकारी में मदद कर सकता हूँ।',
      speechLocale: 'hi-IN',
    },
    pa: {
      fab: 'TAAL ਮਦਦ',
      title: 'TAAL ਸਹਾਇਕ',
      subtitle: 'ਆਫ਼ਲਾਈਨ · ਸਿਰਫ਼ ਵੈੱਬਸਾਈਟ ਮਦਦ',
      scope: 'ਸਿਰਫ਼ TAAL',
      placeholder: 'TAAL ਬਾਰੇ ਪੁੱਛੋ ਜਾਂ ਬੋਲੋ…',
      speakLabel: 'ਸੁਣੋ',
      listening: 'ਸੁਣ ਰਿਹਾ ਹਾਂ…',
      micUnsupported: 'ਇਸ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਆਵਾਜ਼ ਇਨਪੁਟ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਟਾਈਪ ਕਰੋ।',
      voiceOn: 'ਆਟੋ-ਆਵਾਜ਼ ਚਾਲੂ',
      voiceOff: 'ਆਟੋ-ਆਵਾਜ਼ ਬੰਦ',
      greeting:
        'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ TAAL ਮਦਦ ਸਹਾਇਕ ਹਾਂ। ਮੈਂ ਇਸ ਵੈੱਬਸਾਈਟ ਦੀਆਂ ਸਹੂਲਤਾਂ, ਲਾਈਵ ਅੰਕੜਿਆਂ, ਪੇਜ ਨੈਵੀਗੇਸ਼ਨ, ਮੋਡ ਅਤੇ ਥੀਮ ਬਾਰੇ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ। ਮੈਂ ਸਿਰਫ਼ TAAL ਨਾਲ ਸਬੰਧਤ ਸਵਾਲਾਂ ਦੇ ਜਵਾਬ ਦਿੰਦਾ ਹਾਂ।',
      refusal:
        'ਮੈਂ ਸਿਰਫ਼ TAAL ਵੈੱਬਸਾਈਟ ਅਤੇ ਇਸ ਦੀਆਂ ਕਾਰਜਪ੍ਰਣਾਲੀਆਂ (ਨੈਵੀਗੇਸ਼ਨ, DPI ਅੰਕੜੇ, ਸਿਮੂਲੇਸ਼ਨ, ਥੀਮ, ਪ੍ਰਾਈਵੇਸੀ ਅਤੇ CSV/API ਡੇਟਾ ਅਪਲੋਡ) ਨਾਲ ਸਬੰਧਤ ਪੇਸ਼ੇਵਰ ਸਹਾਇਤਾ ਦੇ ਸਕਦਾ ਹਾਂ। ਕਿਰਪਾ ਕਰਕੇ TAAL ਬਾਰੇ ਸਵਾਲ ਪੁੱਛੋ।',
      chips: [
        { label: 'ਮੌਜੂਦਾ DPI', q: 'ਮੌਜੂਦਾ DPI ਕੀ ਹੈ?' },
        { label: 'ਪੌਲੀਰਿਦਮ ਮੋਡ', q: 'ਪੌਲੀਰਿਦਮ ਚਾਲੂ ਕਰੋ' },
        { label: 'ਡੇਟਾ ਜੋੜੋ ਪੇਜ', q: 'ਡੇਟਾ ਜੋੜੋ ਪੇਜ ਖੋਲ੍ਹੋ' },
        { label: 'ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ ਲੋਡ', q: 'ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ ਲੋਡ ਦੱਸੋ' },
        { label: 'CSV ਕਿਵੇਂ ਅਪਲੋਡ ਕਰੀਏ', q: 'CSV ਅਪਲੋਡ ਕਿਵੇਂ ਕਰੀਏ?' },
      ],
      navDone: {
        overview: 'ਓਵਰਵਿਊ (Overview) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ ਸਮਾਰਕ ਬੈਨਰ, ਲਾਈਵ KPI ਅਤੇ ਸਾਰੇ ਮਾਡਿਊਲ ਹਨ।',
        dpi: 'DPI Dial ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ 60-ਮਿੰਟ ਕੁਰਾਮੋਤੋ ਡਾਇਲ, ਸਲਾਈਡਰ ਅਤੇ ਕਤਾਰ ਗ੍ਰਾਫ਼ ਹਨ।',
        cascade: 'ਕੈਸਕੇਡ (Cascade) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ 90-ਮਿੰਟ ਦੀ ਚੇਨ ਦਿਖਦੀ ਹੈ।',
        twin: 'ਕੋਰੀਡੋਰ ਟਵਿਨ (Corridor Twin) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ ਨੋਡ ਅਤੇ ਸੁਰੱਖਿਅਤ ਗਲੀਆਂ ਹਨ।',
        systems: 'ਟ੍ਰਾਂਜ਼ਿਟ ਅਤੇ ਐਨਰਜੀ ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ ਮੈਟਰੋ, ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ ਥਰਮਲ ਮਾਡਲ ਅਤੇ VPP ਹਨ।',
        places: 'ਦਿੱਲੀ ਸਥਾਨ (Places) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ ਸਮਾਰਕ ਗੈਲਰੀ, ਛਾਂਦਾਰ ਰਸਤੇ ਅਤੇ ਲੋਕਲ ਕ੍ਰੈਡਿਟ ਹਨ।',
        validation: 'ਵੈਲੀਡੇਸ਼ਨ ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ OLS ਰਿਗ੍ਰੇਸ਼ਨ ਅਤੇ ਸਕੋਰਕਾਰਡ ਹੈ।',
        data: '+ ਡੇਟਾ ਜੋੜੋ (Add Data) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਤੁਸੀਂ ਨਵੀਂ ਥਾਂ ਜੋੜ ਸਕਦੇ ਹੋ, CSV/JSON ਅਪਲੋਡ ਕਰ ਸਕਦੇ ਹੋ ਜਾਂ API ਡੇਟਾ ਭੇਜ ਸਕਦੇ ਹੋ।',
        problem: 'ਸਮੱਸਿਆ (The Problem) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ ਈ-ਰਿਕਸ਼ਾ, ਮੈਟਰੋ ਅਤੇ ਗ੍ਰਿਡ ਜਾਮ ਦੀ ਪੂਰੀ ਕਹਾਣੀ ਹੈ।',
        math: 'ਗਣਿਤ ਕਿਵੇਂ ਕੰਮ ਕਰਦਾ ਹੈ (How Math Works) ਪੇਜ ਖੁੱਲ੍ਹ ਗਿਆ ਹੈ — ਇੱਥੇ ਸਾਰੇ ਫ਼ਾਰਮੂਲੇ ਆਸਾਨ ਭਾਸ਼ਾ ਵਿੱਚ ਹਨ।',
      },
      modeSwitched: (m) => `ਸਿਮੂਲੇਸ਼ਨ ਮੋਡ ${m === 'polyrhythm' ? 'ਪੌਲੀਰਿਦਮ (ਵੱਖ-ਵੱਖ ਲਹਿਰਾਂ)' : 'ਯੂਨਿਸਨ (ਇਕੱਠੀ ਭੀੜ)'} ਵਿੱਚ ਬਦਲ ਦਿੱਤਾ ਗਿਆ ਹੈ।`,
      themeSwitched: (t) => `ਥੀਮ ${t} ਵਿੱਚ ਬਦਲ ਦਿੱਤੀ ਗਈ ਹੈ।`,
      about:
        'TAAL ਆਵਾਜਾਈ ਅਤੇ ਬਿਜਲੀ ਪ੍ਰਣਾਲੀਆਂ ਵਿੱਚ ਇਕੱਠੀ ਭੀੜ ਦੇ ਸਮੇਂ ਨੂੰ ਮਾਪਦਾ ਹੈ, ਅਨੁਮਾਨ ਲਗਾਉਂਦਾ ਹੈ ਅਤੇ ਬਿਨਾਂ ਲੋਕਾਂ ਨੂੰ ਤੰਗ ਕੀਤੇ ਉਸ ਨੂੰ ਵੱਖ-ਵੱਖ ਸਮੇਂ ਦੀਆਂ ਲਹਿਰਾਂ ਵਿੱਚ ਵੰਡਦਾ ਹੈ।',
      dpiExplain: (d) =>
        d
          ? `${d.corridor.name} (${d.mode}) ਦਾ ਮੌਜੂਦਾ Window DPI R(t) = ${d.kuramoto_window.r.toFixed(3)} ਅਤੇ ਔਸਤ ਸਮਾਂ Ψ = ${d.kuramoto_24h.mean_time} ਹੈ।`
          : 'DPI ਕੁਰਾਮੋਤੋ ਪੈਰਾਮੀਟਰ R(t) ∈ [0, 1] ਨਾਲ ਭੀੜ ਦੇ ਇਕੱਠੇ ਹੋਣ ਦੀ ਤੀਬਰਤਾ ਮਾਪਦਾ ਹੈ।',
      queueExplain: (d) =>
        d
          ? `${d.corridor.name} ਵਿੱਚ ਸਭ ਤੋਂ ਵੱਧ ਭੀੜ ${Math.round(d.queue.peak_queue)} ਲੋਕ ਅਤੇ ਉਡੀਕ ${d.queue.peak_wait_min} ਮਿੰਟ ਹੈ। ਪੌਲੀਰਿਦਮ ਨਾਲ ਸਮਰੱਥਾ +${d.effective_capacity.gain_pct}% ਵਧਦੀ ਹੈ।`
          : 'ਕਤਾਰ ਮਾਡਲ ਹਰ ਮਿੰਟ ਉਡੀਕ ਸਮਾਂ ਅਤੇ ਅਸਲੀ ਸਮਰੱਥਾ ਵਾਧਾ ਗਿਣਦਾ ਹੈ।',
      thermalExplain: (d) =>
        d
          ? `${d.cascade.thermal.ambient_temp_c}°C ਉੱਤੇ ${d.cascade.thermal.rated_kva} kVA ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ ਘੱਟ ਕੇ ${d.cascade.thermal.derated_kva} kVA ਰਹਿ ਜਾਂਦਾ ਹੈ। ਲੋਡ ${d.cascade.thermal.load_kva} kVA (${d.cascade.thermal.loading_pct_derated}%) ਹੈ।`
          : 'TAAL ਗਰਮੀ ਵਿੱਚ IEEE C57.91 ਅਨੁਸਾਰ ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ ਲੋਡ ਅਤੇ ਤਾਪਮਾਨ ਦੀ ਗਿਣਤੀ ਕਰਦਾ ਹੈ।',
      uploadHelp:
        'ਉੱਪਰ ਤੋਂ "+ Add Data" ਖੋਲ੍ਹੋ। ਤੁਸੀਂ ਨਵੀਂ ਥਾਂ ਜੋੜ ਸਕਦੇ ਹੋ, CSV/JSON ਅਪਲੋਡ ਕਰ ਸਕਦੇ ਹੋ ਜਾਂ POST /api/ingest/events ਉੱਤੇ ਲਾਈਵ ਡੇਟਾ ਭੇਜ ਸਕਦੇ ਹੋ।',
      privacyHelp:
        'TAAL DPDP Act 2023 ਦੀ ਪਾਲਣਾ ਕਰਦਾ ਹੈ: ਸਿਰਫ਼ ਇਕੱਠਾ ਡੇਟਾ ਵਰਤਿਆ ਜਾਂਦਾ ਹੈ, ਨਿੱਜੀ ਜਾਣਕਾਰੀ (ਨਾਮ, ਫ਼ੋਨ, ਈਮੇਲ, ਆਧਾਰ) ਆਪਣੇ ਆਪ ਹਟਾ ਦਿੱਤੀ ਜਾਂਦੀ ਹੈ ਅਤੇ Laplace DP (ε = 0.5) ਉਪਲਬਧ ਹੈ।',
      residentHelp: (d) =>
        d
          ? `ਰੈਜ਼ੀਡੈਂਟ ਸ਼ੀਲਡ ਹੁਣ ${d.resident_shield.auto_veto_triggered ? 'ਵੀਟੋ (VETO) ਉੱਤੇ ਹੈ' : 'ਸੁਰੱਖਿਅਤ ਹੈ'}। ਅਨੁਮਾਨਿਤ ਸ਼ੋਰ ${d.resident_shield.estimated_noise_db} dB ਹੈ (ਸੀਮਾ 55 dB)।`
          : 'ਰੈਜ਼ੀਡੈਂਟ ਸ਼ੀਲਡ ਸ਼ੋਰ 55 dB ਤੋਂ ਵੱਧ ਹੋਣ ਜਾਂ ਓਵਰਲੋਡ ਉੱਤੇ ਆਟੋ-ਵੀਟੋ ਲਗਾਉਂਦਾ ਹੈ।',
      olsHelp: (d) =>
        d && d.regression?.sufficient_data
          ? `OLS ਨਤੀਜਾ: Volume R² = ${d.regression.model_a.r2.toFixed(3)} ਬਨਾਮ Volume + DPI R² = ${d.regression.model_b.r2.toFixed(3)} (+${d.regression.delta_r2.toFixed(3)} ਸੁਧਾਰ)।`
          : 'ਵੈਲੀਡੇਸ਼ਨ ਪੇਜ ਉੱਤੇ Volume ਅਤੇ Volume + DPI ਮਾਡਲਾਂ ਦੀ ਤੁਲਨਾ ਹੁੰਦੀ ਹੈ।',
      herdingHelp: (d) =>
        d
          ? `ਮੌਜੂਦਾ ਹਰਡਿੰਗ ਇੰਡੈਕਸ (HHI) = ${d.herding.hhi.toFixed(3)} ਅਤੇ ਵੰਨ-ਸੁਵੰਨਤਾ ${(d.herding.normalized_entropy * 100).toFixed(0)}% ਹੈ।`
          : 'TAAL ਹਰਡਿੰਗ ਰੋਕਣ ਲਈ ਲਾਟਰੀ ਵੰਡ ਅਤੇ HHI ਨਿਗਰਾਨੀ ਵਰਤਦਾ ਹੈ।',
      themesHelp:
        'ਇਸ ਪੋਰਟਲ ਵਿੱਚ 4 ਥੀਮ ਹਨ: Civic Navy (ਡਿਫ਼ਾਲਟ), Forest Civic Green, Royal Heritage Plum ਅਤੇ Evening Civic Slate। ਤੁਸੀਂ ਮੈਨੂੰ ਕਹਿ ਕੇ ਵੀ ਥੀਮ ਬਦਲ ਸਕਦੇ ਹੋ।',
      menuHelp:
        'ਮੈਂ ਪੇਜ ਨੈਵੀਗੇਸ਼ਨ, ਲਾਈਵ DPI, ਉਡੀਕ ਸਮਾਂ, ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ ਲੋਡ, OLS, ਪ੍ਰਾਈਵੇਸੀ, ਮੋਡ/ਥੀਮ ਬਦਲਣ ਅਤੇ ਡੇਟਾ ਅਪਲੋਡ ਬਾਰੇ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ।',
      speechLocale: 'pa-IN',
    },
  };

  let lang = 'en';
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && I18N[saved]) lang = saved;
  } catch (_) {}

  let autoSpeak = false;
  let recognition = null;
  let isListening = false;

  // ---------------- Build Widget DOM ----------------
  const fab = document.createElement('button');
  fab.className = 'taal-chat-fab';
  fab.type = 'button';
  fab.id = 'taalChatFab';
  fab.setAttribute('aria-label', 'Open TAAL Help Assistant');
  fab.setAttribute('aria-expanded', 'false');
  fab.innerHTML = `<span class="taal-chat-fab-dot" aria-hidden="true"></span><span id="taalFabLabel">${I18N[lang].fab}</span>`;

  const panel = document.createElement('aside');
  panel.className = 'taal-chat-panel';
  panel.id = 'taalChatPanel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'TAAL Help Assistant');
  panel.innerHTML = `
    <div class="taal-chat-head">
      <div class="taal-chat-title-row">
        <div class="taal-chat-title">
          <div class="taal-chat-badge">T</div>
          <div>
            <strong id="taalChatTitle"></strong>
            <small id="taalChatSub"></small>
          </div>
        </div>
        <div class="taal-chat-head-actions">
          <button type="button" class="taal-icon-btn" id="taalVoiceToggle" title="Toggle auto voice replies" aria-label="Toggle auto voice replies">🔊</button>
          <button type="button" class="taal-icon-btn" id="taalChatClose" title="Close" aria-label="Close assistant">✕</button>
        </div>
      </div>
      <div class="taal-lang-row">
        <div class="taal-lang-pills" role="group" aria-label="Assistant language">
          <button type="button" class="taal-lang-btn" data-chat-lang="en">EN</button>
          <button type="button" class="taal-lang-btn" data-chat-lang="hi">हिं</button>
          <button type="button" class="taal-lang-btn" data-chat-lang="pa">ਪੰ</button>
        </div>
        <span class="taal-scope-note" id="taalScopeNote"></span>
      </div>
    </div>
    <div class="taal-chat-messages" id="taalChatMessages" aria-live="polite"></div>
    <div class="taal-chips" id="taalChatChips"></div>
    <form class="taal-chat-input-bar" id="taalChatForm">
      <input type="text" class="taal-chat-input" id="taalChatInput" autocomplete="off">
      <button type="button" class="taal-mic-btn" id="taalMicBtn" title="Voice input" aria-label="Voice input">🎙</button>
      <button type="submit" class="taal-send-btn" id="taalSendBtn" title="Send" aria-label="Send message">↑</button>
    </form>
  `;

  document.body.appendChild(fab);
  document.body.appendChild(panel);
  document.getElementById('toast')?.classList.add('taal-toast-shift');

  const msgsEl = panel.querySelector('#taalChatMessages');
  const chipsEl = panel.querySelector('#taalChatChips');
  const inputEl = panel.querySelector('#taalChatInput');
  const micBtn = panel.querySelector('#taalMicBtn');
  const voiceToggle = panel.querySelector('#taalVoiceToggle');

  // ---------------- Speech Synthesis (TTS) ----------------
  function speakText(text) {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const targetLocale = I18N[lang].speechLocale;
      utter.lang = targetLocale;
      const voices = window.speechSynthesis.getVoices();
      const exact = voices.find((v) => v.lang.toLowerCase() === targetLocale.toLowerCase());
      const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(lang));
      if (exact || prefix) utter.voice = exact || prefix;
      utter.rate = 0.98;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  // ---------------- UI Localization ----------------
  function renderLangUI(addGreeting = false) {
    const t = I18N[lang];
    panel.querySelector('#taalChatTitle').textContent = t.title;
    panel.querySelector('#taalChatSub').textContent = t.subtitle;
    panel.querySelector('#taalScopeNote').textContent = t.scope;
    document.getElementById('taalFabLabel').textContent = t.fab;
    inputEl.placeholder = t.placeholder;
    voiceToggle.title = autoSpeak ? t.voiceOn : t.voiceOff;
    voiceToggle.classList.toggle('active', autoSpeak);

    panel.querySelectorAll('[data-chat-lang]').forEach((b) => {
      const act = b.dataset.chatLang === lang;
      b.classList.toggle('active', act);
      b.setAttribute('aria-pressed', String(act));
    });

    chipsEl.innerHTML = '';
    t.chips.forEach((chip) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'taal-chip';
      btn.textContent = chip.label;
      btn.addEventListener('click', () => handleUserQuery(chip.q));
      chipsEl.appendChild(btn);
    });

    if (addGreeting) {
      appendMessage('bot', t.greeting, false);
    }
  }

  function appendMessage(role, text, isRefusal = false, allowSpeak = true) {
    const div = document.createElement('div');
    div.className = `taal-msg ${role}${isRefusal ? ' refusal' : ''}`;
    const body = document.createElement('div');
    body.textContent = text;
    div.appendChild(body);

    if (role === 'bot' && 'speechSynthesis' in window) {
      const footer = document.createElement('div');
      footer.className = 'taal-msg-footer';
      const sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = 'taal-speak-btn';
      sBtn.textContent = `🔊 ${I18N[lang].speakLabel}`;
      sBtn.addEventListener('click', () => speakText(text));
      footer.appendChild(sBtn);
      div.appendChild(footer);
    }

    msgsEl.appendChild(div);
    msgsEl.scrollTop = msgsEl.scrollHeight;

    if (role === 'bot' && autoSpeak && allowSpeak) {
      speakText(text);
    }
  }

  // ---------------- Strict TAAL-Only Local Intent Engine ----------------
  function matchesTerm(text, term) {
    // Use strict word boundaries for short/ASCII terms so e.g. "api" never matches "capital"
    if (/^[a-z0-9\s\-&()²\.\/]+$/i.test(term)) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(text);
    }
    return text.includes(term);
  }

  function hasAny(text, words) {
    return words.some((w) => matchesTerm(text, w));
  }

  function processQuery(raw) {
    const q = raw.trim().toLowerCase();
    const t = I18N[lang];
    const api = window.TAAL_API || {};
    const live = typeof api.getAnalysis === 'function' ? api.getAnalysis() : null;

    // 1. Greetings / Help Menu
    if (/^(hi|hello|hey|namaste|sat sri akal|help|menu)\b/.test(q) || hasAny(q, ['नमस्ते', 'ਮਦਦ', 'मदद', 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ', 'what can you do', 'ਕਿਆ ਕਰ', 'क्या कर'])) {
      return { text: t.menuHelp, refusal: false };
    }

    // 2. Navigation Commands (Real Site Actions!)
    const navIntent = hasAny(q, ['open', 'go to', 'show', 'navigate', 'take me', 'switch to tab', 'खोलो', 'खोल', 'दिखाओ', 'जाओ', 'ਖੋਲ੍ਹੋ', 'ਖੋਲੋ', 'ਦਿਖਾਓ', 'ਜਾਓ', 'kholo', 'dikhao', 'page', 'tab']);
    if (hasAny(q, ['add data', 'custom place', 'new place', 'new street', 'data studio', 'डेटा जोड़ें', 'नई जगह', 'ਡੇਟਾ ਜੋੜੋ', 'ਨਵੀਂ ਥਾਂ', 'add-data'])) {
      if (hasAny(q, ['how', 'कैसे', 'ਕਿਵੇਂ', 'format', 'template', 'column']) && !navIntent) {
        return { text: t.uploadHelp, refusal: false };
      }
      api.goToTab?.('data');
      return { text: t.navDone.data, refusal: false };
    }
    if (hasAny(q, ['the problem', 'e-rickshaw jam', 'metro jam', 'rickshaw jam', 'why taal', 'समस्या', 'ਸਮੱਸਿਆ']) || (navIntent && hasAny(q, ['problem', 'story', 'jam']))) {
      api.goToTab?.('problem');
      return { text: t.navDone.problem, refusal: false };
    }
    if (hasAny(q, ['how math works', 'explain math', 'all formulas', 'formulas', 'glossary', 'calculation', 'calculations', 'गणित', 'ਗਣਿਤ']) || (navIntent && hasAny(q, ['math', 'formula', 'calculations']))) {
      api.goToTab?.('math');
      return { text: t.navDone.math, refusal: false };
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
    if (hasAny(q, ['places', 'gallery', 'monuments', 'visitors', 'mohalla', 'twin moments', 'cool corridor', 'merchant', 'मोहल्ला', 'ਮੋਹੱਲਾ', 'ਵਿਜ਼ਿਟਰ', 'गैलरी', 'ਗੈਲਰੀ'])) {
      api.goToTab?.('places');
      return { text: t.navDone.places, refusal: false };
    }
    if (hasAny(q, ['validation page', 'scorecard', 'prior art', 'comparison matrix', 'वैलिडेशन', 'ਵੈਲੀਡੇਸ਼ਨ', 'स्कोरकार्ड'])) {
      api.goToTab?.('validation');
      return { text: t.navDone.validation, refusal: false };
    }
    if (hasAny(q, ['overview', 'home', 'main page', 'dashboard', 'ओवरव्यू', 'होम', 'ਓਵਰਵਿਊ', 'ਮੁੱਖ'])) {
      api.goToTab?.('overview');
      return { text: t.navDone.overview, refusal: false };
    }

    // 3. Mode Switching (Unison <-> Polyrhythm)
    if (hasAny(q, ['polyrhythm', 'पॉलीरिद्म', 'ਪੌਲੀਰਿਦਮ', 'stagger']) && hasAny(q, ['switch', 'turn on', 'enable', 'mode', 'activate', 'चालू', 'बदल', 'ਚਾਲੂ', 'ਬਦਲ', 'lagao', 'karo', 'on'])) {
      api.setMode?.('polyrhythm');
      return { text: t.modeSwitched('polyrhythm'), refusal: false };
    }
    if (hasAny(q, ['unison', 'यूनिसन', 'ਯੂਨਿਸਨ', 'baseline']) && hasAny(q, ['switch', 'turn on', 'enable', 'mode', 'activate', 'चालू', 'बदल', 'ਚਾਲੂ', 'ਬਦਲ', 'karo', 'on'])) {
      api.setMode?.('unison');
      return { text: t.modeSwitched('unison'), refusal: false };
    }

    // 4. Theme Switching (Civic Portal Themes)
    if (hasAny(q, ['civic navy', 'navy', 'default theme', 'classic'])) {
      api.setTheme?.('nic-classic');
      return { text: t.themeSwitched('Civic Navy & Saffron'), refusal: false };
    }
    if (hasAny(q, ['forest', 'green theme', 'forest civic'])) {
      api.setTheme?.('forest-civic');
      return { text: t.themeSwitched('Forest Civic Green'), refusal: false };
    }
    if (hasAny(q, ['plum', 'royal plum', 'heritage plum', 'purple theme'])) {
      api.setTheme?.('royal-plum');
      return { text: t.themeSwitched('Royal Heritage Plum'), refusal: false };
    }
    if (hasAny(q, ['slate', 'evening', 'dark mode', 'midnight'])) {
      api.setTheme?.('midnight-gov');
      return { text: t.themeSwitched('Evening Civic Slate'), refusal: false };
    }
    if (hasAny(q, ['theme', 'color', 'colour', 'dark mode', 'light mode', 'थीम', 'ਥੀਮ', 'ਰੰਗ', 'रंग'])) {
      return { text: t.themesHelp, refusal: false };
    }

    // 5. TAAL Domain Knowledge & Live Metrics Q&A
    if (hasAny(q, ['dpi', 'kuramoto', 'phase', 'coherence', 'r(t)', 'psi', 'ਡੀਪੀਆਈ', 'डीपीआई'])) {
      return { text: t.dpiExplain(live), refusal: false };
    }
    if (hasAny(q, ['queue', 'wait', 'gate', 'capacity', 'crowd', 'लाइन', 'इंतजार', 'इंतज़ार', 'भीड़', 'ਕਤਾਰ', 'ਉਡੀਕ', 'ਭੀੜ'])) {
      return { text: t.queueExplain(live), refusal: false };
    }
    if (hasAny(q, ['transformer', 'feeder', 'thermal', 'kva', 'derat', 'hot-spot', 'hotspot', 'aging', 'bess', 'vpp', 'battery', 'ट्रांसफॉर्मर', 'ट्रांसफ़ॉर्मर', 'लोड', 'ਟ੍ਰਾਂਸਫ਼ਾਰਮਰ', 'ਲੋਡ', 'ਬਿਜਲੀ', 'बिजली'])) {
      return { text: t.thermalExplain(live), refusal: false };
    }
    if (hasAny(q, ['csv', 'json', 'upload', 'api', 'ingest', 'sensor', 'esp32', 'अपलोड', 'ਅਪਲੋਡ', 'डेटा', 'ਡੇਟਾ'])) {
      return { text: t.uploadHelp, refusal: false };
    }
    if (hasAny(q, ['privacy', 'dpdp', 'pii', 'laplace', 'epsilon', 'security', 'प्राइवेसी', 'ਪ੍ਰਾਈਵੇਸੀ', 'ਡਾਟਾ ਸੁਰੱਖਿਆ'])) {
      return { text: t.privacyHelp, refusal: false };
    }
    if (hasAny(q, ['resident', 'shield', 'veto', 'noise', 'mohalla council', 'ballimaran', 'dariba', 'शील्ड', 'वीटो', 'शोर', 'ਸ਼ੀਲਡ', 'ਵੀਟੋ', 'ਸ਼ੋਰ'])) {
      return { text: t.residentHelp(live), refusal: false };
    }
    if (hasAny(q, ['ols', 'regression', 'r2', 'r²', 'rmse', 'aic', 'hypothesis', 'sync-vs-volume', 'रिग्रेशन', 'ਰਿਗ੍ਰੇਸ਼ਨ', 'ਵੈਲੀਡੇਸ਼ਨ'])) {
      return { text: t.olsHelp(live), refusal: false };
    }
    if (hasAny(q, ['herd', 'hhi', 'entropy', 'lottery', 'हर्डिंग', 'ਹਰਡਿੰਗ', 'ਲੌਟਰੀ'])) {
      return { text: t.herdingHelp(live), refusal: false };
    }
    if (hasAny(q, ['what is taal', 'about taal', 'taal', 'red fort', 'chandni chowk', 'akshardham', 'india gate', 'ताल क्या', 'ਤਾਅਲ ਕੀ', 'TAAL'])) {
      return { text: t.about, refusal: false };
    }

    // 6. Strict Professional Refusal for ANY Extra / Off-Topic Query
    return { text: t.refusal, refusal: true };
  }

  function handleUserQuery(text) {
    const clean = text.trim();
    if (!clean) return;
    appendMessage('user', clean, false, false);
    inputEl.value = '';
    const reply = processQuery(clean);
    setTimeout(() => appendMessage('bot', reply.text, reply.refusal, true), 160);
  }

  // ---------------- Voice Input (Web Speech API STT) ----------------
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  function toggleListening() {
    if (!SpeechRec) {
      appendMessage('bot', I18N[lang].micUnsupported, true, false);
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
        let finalStr = '';
        let interimStr = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const piece = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) finalStr += piece;
          else interimStr += piece;
        }
        inputEl.value = (finalStr || interimStr).trim();
        if (finalStr.trim()) {
          handleUserQuery(finalStr.trim());
        }
      };
      recognition.onerror = () => {
        isListening = false;
        micBtn.classList.remove('listening');
        inputEl.placeholder = I18N[lang].placeholder;
      };
      recognition.onend = () => {
        isListening = false;
        micBtn.classList.remove('listening');
        inputEl.placeholder = I18N[lang].placeholder;
      };
      recognition.start();
    } catch (_) {
      appendMessage('bot', I18N[lang].micUnsupported, true, false);
    }
  }

  // ---------------- Event Wiring ----------------
  function setOpen(open) {
    panel.classList.toggle('open', open);
    fab.setAttribute('aria-expanded', String(open));
    if (open) {
      setTimeout(() => inputEl.focus(), 180);
    }
  }

  fab.addEventListener('click', () => setOpen(!panel.classList.contains('open')));
  panel.querySelector('#taalChatClose').addEventListener('click', () => setOpen(false));
  micBtn.addEventListener('click', toggleListening);

  voiceToggle.addEventListener('click', () => {
    autoSpeak = !autoSpeak;
    voiceToggle.classList.toggle('active', autoSpeak);
    voiceToggle.title = autoSpeak ? I18N[lang].voiceOn : I18N[lang].voiceOff;
    if (!autoSpeak && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  });

  panel.querySelectorAll('[data-chat-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.chatLang;
      if (!I18N[next] || next === lang) return;
      lang = next;
      try { localStorage.setItem(LANG_KEY, lang); } catch (_) {}
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      renderLangUI(true);
    });
  });

  panel.querySelector('#taalChatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    handleUserQuery(inputEl.value);
  });

  // Boot with localized greeting
  renderLangUI(true);
})();
