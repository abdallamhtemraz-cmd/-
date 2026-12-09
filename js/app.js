/* =====================================================
     SUPABASE
  ===================================================== */

  const SUPABASE_URL =
    'https://nwgcvifsdveerllbmbgp.supabase.co';

  const SUPABASE_ANON_KEY =
    'sb_publishable_xGXiD-DTd3qknbjxQ4luDw_1yDkwSZC';

  const sb =
    supabase.createClient(
      SUPABASE_URL,
      SUPABASE_ANON_KEY
    );


  /* =====================================================
     GLOBALS
  ===================================================== */

  let currentRole = 'guest';

  let allRequests = [];

  let editingId = null;

  let selectedImageFiles = [];

  let existingImageUrls = [];

  let removedExistingImageUrls = [];

  let submitting = false;

  let requestChannel = null;

  let lastRealtimeNotice = 0;
  let realtimeRefreshTimer = null;

  // Batch bursty realtime events into one refresh to reduce repeated queries.
  function scheduleRealtimeRefresh(resetRequests = false){
    if(realtimeRefreshTimer){
      clearTimeout(realtimeRefreshTimer);
    }

    realtimeRefreshTimer = setTimeout(() => {
      realtimeRefreshTimer = null;
      loadPendingCount();

      const requestsPageEl = $('#requestsPage');
      if(
        requestsPageEl &&
        !requestsPageEl.classList.contains('hidden')
      ){
        loadRequests(resetRequests);
      }
    }, 300);
  }


  const $ = s =>
    document.querySelector(s);

  const $$ = s =>
    [...document.querySelectorAll(s)];


  /* =====================================================
     DATE + TIME
  ===================================================== */

  const arDate = v => {

    if(!v) return '—';

    const d = new Date(v);

    if(Number.isNaN(d.getTime()))
      return '—';

    const date =
      d.toLocaleDateString(
        'en-GB',
        {
          day:'2-digit',
          month:'2-digit',
          year:'numeric'
        }
      );

    let h = d.getHours();

    const m =
      String(d.getMinutes()).padStart(2,'0');

    const ap =
      h >= 12 ? 'PM' : 'AM';

    h = h % 12 || 12;

    return `${date} ${String(h).padStart(2,'0')}:${m} ${ap}`;
  };


  /* =====================================================
     TOAST
  ===================================================== */

  function toast(msg){

    const t = $('#toast');

    t.textContent = msg;

    t.classList.remove('hidden');

    clearTimeout(t._timer);

    t._timer =
      setTimeout(
        () => t.classList.add('hidden'),
        3000
      );
  }


  /* =====================================================
     VALIDATION HELPERS
  ===================================================== */

  function isArabicName(v){

    return /^[\u0600-\u06FF\s]+$/.test(
      String(v || '').trim()
    );

  }


  function onlyDigits(id,max){

    const el = $(id);

    if(!el) return;

    el.addEventListener(
      'input',
      e => {

        e.target.value =
          e.target.value
            .replace(/\D/g,'')
            .slice(0,max);

      }
    );

  }


  onlyDigits('#nationalId',14);

  onlyDigits('#phone',11);

  onlyDigits('#searchNational',14);

  onlyDigits('#searchPhone',11);


  ['#paidAmount','#remainingAmount']
    .forEach(id => {

      const el = $(id);

      if(!el) return;

      el.addEventListener(
        'input',
        e => {

          e.target.value =
            e.target.value
              .replace(/[^0-9.]/g,'');

        }
      );

    });


  /* =====================================================
     PAGE SWITCH
  ===================================================== */

  function routeFor(role, page){
    if(page === 'login') return '/login';
    return (role === 'admin' ? '/admin/' : '/ghest/') + page;
  }

  function switchPage(name, options={}){
    if(name === 'requests' && currentRole !== 'admin'){
      toast('صفحة الطلبات متاحة للأدمن فقط');
      name = 'home';
    }
    $$('.page').forEach(x => x.classList.add('hidden'));
    const page = $('#' + name + 'Page');
    if(page) page.classList.remove('hidden');
    // Keep navigation and home cards visibly selected for the current page.
    $$('[data-page]').forEach(b => {
      const selected = b.dataset.page === name;
      b.classList.toggle('active', selected);
      if(b.matches('.nav .btn[data-page]')) b.setAttribute('aria-current', selected ? 'page' : 'false');
    });
    if(name === 'inquiry') loadInquiry();
    if(name === 'requests'){
      loadRequests();
      $('#requestNotifyDot').classList.add('hidden');
    }
    const nextPath = routeFor(currentRole, name);
    if(options.replace){
      history.replaceState({role:currentRole,page:name},'',nextPath);
    }else if(!options.fromPop && location.pathname !== nextPath){
      history.pushState({role:currentRole,page:name},'',nextPath);
    }
  }

  function parseRoute(){
    const p = (location.pathname || '/').replace(/\/+$/,'') || '/';
    if(p === '/login') return {role:null,page:'login'};
    const m = p.match(/^\/(admin|ghest)\/(home|inquiry|add|requests)$/i);
    if(m) return {role:m[1].toLowerCase()==='admin'?'admin':'guest',page:m[2].toLowerCase()};
    return {role:null,page:'login'};
  }

  window.addEventListener('popstate', async () => {
    const r = parseRoute();
    if(r.page === 'login'){
      $('#appView').classList.add('hidden');
      $('#loginView').classList.remove('hidden');
      return;
    }
    if(r.role === 'guest'){
      if(currentRole !== 'guest'){
        currentRole = 'guest';
        $('#loginView').classList.add('hidden');
        $('#appView').classList.remove('hidden');
        $('#roleLabel').textContent = 'ضيف';
        $('#requestsNav').classList.add('hidden');
        $('#requestsCard').classList.add('hidden');
      }
      if(r.page === 'requests'){ history.replaceState({role:'guest',page:'home'},'','/ghest/home'); switchPage('home',{fromPop:true}); } else switchPage(r.page,{fromPop:true});
      return;
    }
    if(r.role === 'admin' && currentRole === 'admin'){
      switchPage(r.page,{fromPop:true});
      return;
    }
    $('#appView').classList.add('hidden');
    $('#loginView').classList.remove('hidden');
    toast('سجّل دخول الأدمن لفتح هذه الصفحة');
    history.replaceState({page:'login'},'','/login');
  });

  $$('[data-page]')
    .forEach(
      b =>
        b.addEventListener(
          'click',
          () => switchPage(b.dataset.page)
        )
    );


  /* =====================================================
     LOGIN
  ===================================================== */

  $('#showAdminBtn').onclick =
    () =>
      $('#adminLoginBox')
        .classList.toggle('hidden');


  $('#guestBtn').onclick =
    () =>
      enterApp('guest');

 
async function enterApp(role, targetPage = 'home', routeOptions = {}) {
  currentRole = role;

  $('#loginView').classList.add('hidden');
  $('#appView').classList.remove('hidden');

  let displayName = 'ضيف';

  if (role === 'admin') {
    const { data: { user } } = await sb.auth.getUser();

    if (user) {
      if (user.id === 'a3f7c3c8-72b6-4d33-88a5-5e4f151a9fb3') {
        displayName = 'Wessam';
      } else if (user.id === '6fbf576f-f50e-40fd-bff6-637098e4ace9') {
        displayName = 'Abdalla';
      } else {
        displayName = 'أدمن';
      }
    } else {
      displayName = 'أدمن';
    }
  }

  $('#roleLabel').textContent = displayName;

  $('#requestsNav').classList.toggle('hidden', role !== 'admin');
  $('#requestsCard').classList.toggle('hidden', role !== 'admin');

  if (role === 'admin') {
    await loadPendingCount();
    startRequestRealtime();
  }

  switchPage(targetPage, routeOptions);
}


  $('#adminLoginBtn').onclick =
    async () => {

      const username =
        $('#adminEmail')
          .value
          .trim()
          .toLowerCase();

      const password =
        $('#adminPassword').value;


      if(!username || !password)
        return toast(
          'اكتب اسم المستخدم وكلمة المرور'
        );


      if(!/^[a-z0-9._-]+$/.test(username))
        return toast(
          'اسم المستخدم يجب أن يحتوي على حروف إنجليزية أو أرقام فقط'
        );


      const email =
        username + '@gmail.com';


      const {
        data,
        error
      } =
        await sb.auth.signInWithPassword({
          email,
          password
        });


      if(error)
        return toast(
          'بيانات الأدمن غير صحيحة'
        );


      const {
        data: profile,
        error: pErr
      } =
        await sb
          .from('admin_profiles')
          .select('user_id')
          .eq('user_id',data.user.id)
          .maybeSingle();


      if(pErr || !profile){

        await sb.auth.signOut();

        return toast(
          'هذا الحساب ليس أدمن'
        );

      }


      await enterApp('admin');

    };


  $('#logoutBtn').onclick =
    async () => {
      if(currentRole === 'admin') await sb.auth.signOut();
      history.replaceState({page:'login'},'', '/login');
      location.reload();
    };


  /* =====================================================
     DYNAMIC FIELDS
  ===================================================== */

  $('#caseType').onchange =
    renderDynamic;


  function renderDynamic(){

    const type =
      $('#caseType').value;

    const d =
      $('#dynamicFields');

    d.innerHTML = '';


    if(type === 'بدل تالف أو فاقد'){

      d.innerHTML = `
        <div class="field">
          <label>المكتب التابع له *</label>
          <input
            id="officeName"
            class="input"
            maxlength="120"
          >
        </div>
      `;

    }


    if(type === 'فصل'){

      d.innerHTML = `
        <div class="field">
          <label>سبب الفصل *</label>

          <select
            id="separationReason"
            class="select"
          >
            <option value="">اختر</option>
            <option>زواج</option>
            <option>طلاق</option>
          </select>
        </div>
      `;

    }


    if(type === 'ضم'){

      d.innerHTML = `
        <div class="grid">

          <div class="field">

            <label>سبب الضم *</label>

            <select
              id="mergeReason"
              class="select"
            >
              <option value="">اختر</option>
              <option value="زواج">زواج</option>
              <option value="ابن/ابنة">ابن/ابنة</option>
            </select>

          </div>


          <div class="field">

            <label>
              اسم الشخص المرتبط بالضم رباعي *
            </label>

            <input
              id="relatedName"
              class="input"
              maxlength="100"
            >

          </div>


          <div class="field">

            <label>
              الرقم القومي للشخص المرتبط (14 رقم) *
            </label>

            <input
              id="relatedNationalId"
              class="input"
              inputmode="numeric"
              maxlength="14"
            >

          </div>

        </div>
      `;

    }


    if(type === 'نقل محافظة أخرى'){

      d.innerHTML = `
        <div class="grid">

          <div class="field">

            <label>
              المحافظة الحالية *
            </label>

            <input
              id="fromGovernorate"
              class="input"
              maxlength="80"
            >

          </div>


          <div class="field">

            <label>
              المحافظة المطلوب النقل إليها *
            </label>

            <input
              id="toGovernorate"
              class="input"
              maxlength="80"
            >

          </div>

        </div>
      `;

    }


    const r =
      $('#relatedNationalId');

    if(r){

      r.addEventListener(
        'input',
        e => {

          e.target.value =
            e.target.value
              .replace(/\D/g,'')
              .slice(0,14);

        }
      );

    }

  }


  /* =====================================================
     IMAGES
  ===================================================== */

  function hasImages(){

    return (
      selectedImageFiles.length > 0 ||
      existingImageUrls.length > 0
    );

  }


  function formData(){

    return {

      full_name:
        $('#fullName').value.trim(),

      mother_name:
        $('#motherName').value.trim(),

      national_id:
        $('#nationalId').value.trim(),

      factory_number:
        $('#factoryNumber').value.trim(),

      phone:
        $('#phone').value.trim(),

      paid_amount:
        $('#paidAmount').value === ''
          ? null
          : Number($('#paidAmount').value),

      remaining_amount:
        $('#remainingAmount').value === ''
          ? null
          : Number($('#remainingAmount').value),

      case_type:
        $('#caseType').value || null,

      office_name:
        $('#officeName')?.value.trim() || null,

      separation_reason:
        $('#separationReason')?.value || null,

      merge_reason:
        $('#mergeReason')?.value || null,

      related_name:
        $('#relatedName')?.value.trim() || null,

      related_national_id:
        $('#relatedNationalId')?.value.trim() || null,

      from_governorate:
        $('#fromGovernorate')?.value.trim() || null,

      to_governorate:
        $('#toGovernorate')?.value.trim() || null

    };

  }


  function validate(v){

    $$('.error')
      .forEach(
        x => x.textContent = ''
      );


    let ok = true;

    const withImages =
      hasImages();


    const err = (key,message) => {

      const e =
        document.querySelector(
          `[data-e="${key}"]`
        );

      if(e)
        e.textContent = message;

      ok = false;

    };


    if(
      !v.full_name ||
      !isArabicName(v.full_name) ||
      v.full_name.split(/\s+/).length < 4
    ){

      err(
        'fullName',
        'اكتب الاسم رباعي بحروف عربية فقط'
      );

    }


    if(!/^\d{11}$/.test(v.phone)){

      err(
        'phone',
        'رقم الهاتف لازم 11 رقم بالضبط'
      );

    }


    /*
      لو فيه صور:
      الاسم + الهاتف فقط
    */

    if(withImages)
      return ok;


    if(
      !v.mother_name ||
      !isArabicName(v.mother_name)
    ){

      err(
        'motherName',
        'اسم الأم حروف عربية فقط'
      );

    }


    if(!/^\d{14}$/.test(v.national_id)){

      err(
        'nationalId',
        'الرقم القومي لازم 14 رقم بالضبط'
      );

    }


    if(
      !/^[A-Za-z0-9\u0600-\u06FF\-\/]+$/
        .test(v.factory_number)
    ){

      err(
        'factoryNumber',
        'رقم المصنع مطلوب ويمكن أن يحتوي حروف وأرقام'
      );

    }


    if(
      v.paid_amount === null ||
      Number.isNaN(v.paid_amount) ||
      v.paid_amount < 0
    ){

      err(
        'paidAmount',
        'اكتب قيمة صحيحة'
      );

    }


    if(
      v.remaining_amount === null ||
      Number.isNaN(v.remaining_amount) ||
      v.remaining_amount < 0
    ){

      err(
        'remainingAmount',
        'اكتب قيمة صحيحة'
      );

    }


    if(!v.case_type){

      err(
        'caseType',
        'اختر سبب الحالة'
      );

    }


    if(
      v.case_type === 'بدل تالف أو فاقد' &&
      !v.office_name
    ){

      ok = false;

    }


    if(
      v.case_type === 'فصل' &&
      !v.separation_reason
    ){

      ok = false;

    }


    if(
      v.case_type === 'ضم' &&
      (
        !v.merge_reason ||
        !v.related_name ||
        !isArabicName(v.related_name) ||
        !/^\d{14}$/.test(
          v.related_national_id || ''
        )
      )
    ){

      ok = false;

    }


    if(
      v.case_type === 'نقل محافظة أخرى' &&
      (
        !v.from_governorate ||
        !v.to_governorate
      )
    ){

      ok = false;

    }


    return ok;

  }


  /* =====================================================
     DUPLICATE HASH
  ===================================================== */

  function canonicalRequest(
    v,
    imageUrls = []
  ){

    return [

      v.full_name,
      v.mother_name,
      v.national_id,
      v.factory_number,
      v.phone,
      v.paid_amount,
      v.remaining_amount,
      v.case_type,
      v.office_name,
      v.separation_reason,
      v.merge_reason,
      v.related_name,
      v.related_national_id,
      v.from_governorate,
      v.to_governorate,

      [...imageUrls]
        .sort()
        .join(',')

    ]
      .map(
        x => String(x ?? '').trim()
      )
      .join('|');

  }


  async function makeHash(
    v,
    imageUrls = []
  ){

    const data =
      new TextEncoder().encode(
        canonicalRequest(v,imageUrls)
      );


    const digest =
      await crypto.subtle.digest(
        'SHA-256',
        data
      );


    return [
      ...new Uint8Array(digest)
    ]
      .map(
        b => b
          .toString(16)
          .padStart(2,'0')
      )
      .join('');

  }


  /* =====================================================
     IMAGE PREVIEW
  ===================================================== */

  function renderSelectedImages(){

    const box =
      $('#imagePreviewGrid');

    box.innerHTML = '';


    existingImageUrls.forEach(
      (url,i) => {

        const el =
          document.createElement('div');

        el.className =
          'image-thumb';


        const img =
          document.createElement('img');

        img.src = url;

        img.alt =
          `صورة ${i+1}`;


        const button =
          document.createElement('button');

        button.type = 'button';

        button.title =
          'حذف الصورة';

        button.textContent = '×';


        button.onclick = () => {

          removedExistingImageUrls
            .push(url);

          existingImageUrls
            .splice(i,1);

          renderSelectedImages();

        };


        el.appendChild(img);

        el.appendChild(button);

        box.appendChild(el);

      }
    );


    selectedImageFiles.forEach(
      (file,i) => {

        const el =
          document.createElement('div');

        el.className =
          'image-thumb';


        const img =
          document.createElement('img');

        img.alt =
          `صورة جديدة ${i+1}`;


        el.appendChild(img);


        const b =
          document.createElement('button');

        b.type = 'button';

        b.title =
          'حذف الصورة';

        b.textContent = '×';


        b.onclick = () => {

          selectedImageFiles
            .splice(i,1);

          renderSelectedImages();

        };


        el.appendChild(b);

        box.appendChild(el);


        const reader =
          new FileReader();

        reader.onload =
          e =>
            img.src =
              e.target.result;

        reader.readAsDataURL(file);

      }
    );

  }


  function addChosenImages(e){
    const files = [...(e.target.files || [])];
    const valid = files.filter(f => f.type.startsWith('image/') && f.size <= 8 * 1024 * 1024);
    if(valid.length < files.length) toast('تم تجاهل ملف غير صالح أو صورة أكبر من 8 ميجابايت');
    selectedImageFiles.push(...valid);
    e.target.value = '';
    renderSelectedImages();
  }
  $('#requestImages').addEventListener('change', addChosenImages);
  $('#requestCameraImages').addEventListener('change', addChosenImages);
  $('#chooseGalleryBtn').onclick = () => $('#requestImages').click();
  $('#takePhotoBtn').onclick = () => $('#requestCameraImages').click();


  $('#removeAllImagesBtn').onclick =
    () => {

      removedExistingImageUrls
        .push(...existingImageUrls);

      existingImageUrls = [];

      selectedImageFiles = [];

      renderSelectedImages();

      toast(
        'تم حذف كل الصور من الطلب'
      );

    };


  /* =====================================================
     STORAGE
  ===================================================== */

  async function uploadImage(file){

    if(!file)
      return null;


    if(
      file.size >
      8 * 1024 * 1024
    ){

      throw new Error(
        'حجم الصورة أكبر من 8 ميجابايت'
      );

    }


    if(!file.type.startsWith('image/')){

      throw new Error(
        'الملف لازم يكون صورة'
      );

    }


    const ext =
      (
        file.name
          .split('.')
          .pop() ||
        'jpg'
      )
      .toLowerCase()
      .replace(
        /[^a-z0-9]/g,
        ''
      ) || 'jpg';


    const path =
      `requests/${crypto.randomUUID()}.${ext}`;


    const {
      error
    } =
      await sb.storage
        .from('request-images')
        .upload(
          path,
          file,
          {
            contentType:file.type,
            upsert:false
          }
        );


    if(error){

      throw new Error(
        'تعذر رفع الصورة: ' +
        error.message
      );

    }


    const {
      data
    } =
      sb.storage
        .from('request-images')
        .getPublicUrl(path);


    return data.publicUrl;

  }


  async function removeStorageUrls(urls){

    const marker =
      '/storage/v1/object/public/request-images/';


    const paths =
      urls
        .map(
          u => {

            const i =
              String(u || '')
                .indexOf(marker);

            return i >= 0
              ? decodeURIComponent(
                  String(u)
                    .slice(
                      i + marker.length
                    )
                )
              : null;

          }
        )
        .filter(Boolean);


    if(paths.length){

      await sb.storage
        .from('request-images')
        .remove(paths);

    }

  }


  /* =====================================================
     SUBMIT REQUEST
  ===================================================== */

  $('#requestForm').onsubmit =
    async e => {

      e.preventDefault();


      /*
        حماية إضافية ضد الضغط المتكرر
      */

      if(submitting)
        return;


      const v =
        formData();


      if(!validate(v)){

        return toast(
          hasImages()
            ? 'اكتب الاسم ورقم الهاتف بشكل صحيح'
            : 'راجع البيانات المطلوبة'
        );

      }


      submitting = true;


      const btn =
        $('#submitRequestBtn');


      btn.disabled = true;

      btn.classList.add(
        'submit-busy'
      );

      btn.textContent =
        'جاري الإرسال...';


      let uploaded = [];


      try{

        /*
          رفع الصور الجديدة
        */

        for(
          const file
          of selectedImageFiles
        ){

          const url =
            await uploadImage(file);

          if(url)
            uploaded.push(url);

        }


        /*
          دمج الصور القديمة والجديدة
        */

        const finalImages =
          [
            ...existingImageUrls,
            ...uploaded
          ];


        /*
          Hash يعتمد على كل البيانات + كل الصور
        */

        const hash =
          await makeHash(
            v,
            finalImages
          );


        /*
          فحص التكرار
        */

        let duplicateQ =
          sb
            .from('requests')
            .select('id,status')
            .eq(
              'request_hash',
              hash
            );


        if(editingId){

          duplicateQ =
            duplicateQ.neq(
              'id',
              editingId
            );

        }


        const {
          data: dupe,
          error: dupeErr
        } =
          await duplicateQ
            .limit(1)
            .maybeSingle();


        if(
          dupeErr &&
          dupeErr.code !== 'PGRST116'
        ){

          throw dupeErr;

        }


        if(dupe){

          await removeStorageUrls(
            uploaded
          );


          return toast(
            'هذا الطلب موجود بالفعل، لن يتم تكراره.'
          );

        }


        /*
          تجهيز البيانات
        */

        const payload = {

          ...v,

          image_urls:
            finalImages,

          status:
            'pending',

          reviewed_at:
            null,

          reviewed_by:
            null,

          rejection_reason:
            null,

          request_hash:
            hash

        };


        let res;


        /*
          تعديل طلب موجود
        */

        if(editingId){

          /*
            نحاول تحديث نفس السجل أولاً. لا نرسل عمود resubmitted_at
            لأنه قد لا يكون موجوداً في مخطط Supabase الحالي.
          */
          res = await sb
            .from('requests')
            .update(payload)
            .eq('id', editingId)
            .select('id')
            .maybeSingle();

          /*
            لو سياسة RLS منعت التحديث أو لم يرجع السجل،
            ننشئ طلب مراجعة جديداً حتى يصل للأدمن في قائمة الطلبات.
          */
          if(res.error || !res.data){
            const updateError = res.error;
            const retry = await sb
              .from('requests')
              .insert(payload)
              .select('id')
              .maybeSingle();

            if(retry.error){
              console.error('Update failed:', updateError, 'Resubmit insert failed:', retry.error);
              res = retry;
            }else{
              res = retry;
            }
          }

        }

        /*
          طلب جديد
        */

        else{

          res =
            await sb
              .from('requests')
              .insert(payload);

        }


        if(res.error){

          await removeStorageUrls(
            uploaded
          );


          if(
            res.error.code === '23505'
          ){

            return toast(
              'الطلب موجود بالفعل، تم منع التكرار.'
            );

          }


          return toast(
            'تعذر حفظ الطلب: ' +
            res.error.message
          );

        }


        /*
          حذف الصور القديمة التي اختار المستخدم حذفها
        */

        if(
          editingId &&
          removedExistingImageUrls.length
        ){

          await removeStorageUrls(
            removedExistingImageUrls
          );

        }


        toast(
          editingId
            ? 'تم إرسال التعديل للأدمن'
            : 'تم إرسال الطلب للأدمن'
        );


        resetForm();


        switchPage(
          'inquiry'
        );


      }catch(err){

        await removeStorageUrls(
          uploaded
        ).catch(
          () => {}
        );


        toast(
          err?.message ||
          'حدث خطأ أثناء إرسال الطلب'
        );


      }finally{

        submitting = false;

        btn.disabled = false;

        btn.classList.remove(
          'submit-busy'
        );

        btn.textContent =
          editingId
            ? 'إرسال التعديل للأدمن'
            : 'إرسال الطلب';

      }

    };


  /* =====================================================
     RESET FORM
  ===================================================== */

  function resetForm(){

    editingId = null;

    selectedImageFiles = [];

    existingImageUrls = [];

    removedExistingImageUrls = [];


    $('#requestForm').reset();

    const addHeading = $('#addPage .panel-head h2');
    const addDescription = $('#addPage .panel-head .muted');
    if(addHeading) addHeading.textContent = 'إضافة طلب جديد';
    if(addDescription){ addDescription.textContent = 'بدون صور: كل البيانات مطلوبة. مع الصور: الاسم + الهاتف فقط.'; addDescription.classList.remove('edit-mode-note'); }
    const submitButton = $('#submitRequestBtn');
    if(submitButton) submitButton.textContent = 'إرسال الطلب';

    $('#dynamicFields').innerHTML = '';

    $('#imagePreviewGrid').innerHTML = '';


    $$('.error')
      .forEach(
        x => x.textContent = ''
      );

  }


  $('#cancelFormBtn').onclick =
    () => {

      resetForm();

      switchPage('home');

    };


  /* =====================================================
     INQUIRY
  ===================================================== */

  const PAGE_SIZE = 50;

  let inquiryPage = 0;

  let inquiryTotal = 0;

  let inquiryTimer = null;

  let requestsPage = 0;

  let requestsTotal = 0;


  async function loadInquiry(
    resetPage = true
  ){

    if(resetPage)
      inquiryPage = 0;


    const n =
      $('#searchName')
        .value
        .trim();

    const nid =
      $('#searchNational')
        .value
        .trim();

    const ph =
      $('#searchPhone')
        .value
        .trim();


    let q =
      sb
        .from('requests_public')
        .select(
          '*',
          {count:'exact'}
        )
        .order(
          'serial_no',
          {ascending:true}
        )
        .range(
          inquiryPage * PAGE_SIZE,
          (inquiryPage + 1) * PAGE_SIZE - 1
        );


    if(n)
      q =
        q.ilike(
          'full_name',
          `%${n}%`
        );


    if(nid)
      q =
        q.ilike(
          'national_id',
          `%${nid}%`
        );


    if(ph)
      q =
        q.ilike(
          'phone',
          `%${ph}%`
        );


    const {
      data,
      error,
      count
    } =
      await q;


    if(error){

      $('#inquiryBody')
        .innerHTML = '';

      $('#inquiryEmpty')
        .classList
        .remove('hidden');

      return toast(
        'تعذر تحميل الاستعلام'
      );

    }


    allRequests =
      data || [];

    inquiryTotal =
      count || 0;


    renderInquiry();

    updateInquiryPager();

  }


  function updateInquiryPager(){

    const pages =
      Math.max(
        1,
        Math.ceil(
          inquiryTotal /
          PAGE_SIZE
        )
      );


    $('#inquiryPageInfo')
      .textContent =
      `صفحة ${inquiryPage + 1} من ${pages}`;


    $('#inquiryPrev')
      .disabled =
      inquiryPage === 0;


    $('#inquiryNext')
      .disabled =
      inquiryPage >= pages - 1 ||
      inquiryTotal === 0;

  }


  function statusBadge(s){

    if(s === 'done'){

      return `
        <span class="badge done">
          تم
        </span>
      `;

    }


    if(s === 'rejected'){

      return `
        <span class="badge rejected">
          ملغي
        </span>
      `;

    }


    return `
      <span class="badge pending">
        قيد المراجعة
      </span>
    `;

  }


  function renderInquiry(){

    const rows =
      allRequests;


    $('#inquiryEmpty')
      .classList
      .toggle(
        'hidden',
        rows.length > 0
      );


    $('#inquiryBody')
      .innerHTML =
      rows
        .map(
          x => `

            <tr
              class="clickable"
              data-id="${x.id}"
            >

              <td>
                #${esc(x.serial_no)}
              </td>

              <td>
                ${esc(x.full_name)}
              </td>

              <td>
                ${esc(x.national_id)}
              </td>

              <td>
                ${esc(x.mother_name)}
              </td>

              <td>
                ${esc(x.phone)}
              </td>

              <td>
                ${arDate(x.created_at)}
              </td>

              <td>
                ${arDate(x.reviewed_at)}
              </td>

              <td>
                ${x.reviewed_by_name ? esc(x.reviewed_by_name) : '—'}
              </td>

              <td>
                ${esc(x.case_type)}
              </td>

              <td>
                ${
                  x.paid_amount === null ||
                  x.paid_amount === undefined
                    ? '—'
                    : Number(
                        x.paid_amount
                      ).toLocaleString('ar-EG')
                }
              </td>

              <td>
                ${statusBadge(x.status)}
              </td>

            </tr>

          `
        )
        .join('');


    $$('#inquiryBody tr')
      .forEach(
        r =>
          r.onclick =
            () =>
              openDetails(
                r.dataset.id
              )
      );

  }


  ['#searchName','#searchNational','#searchPhone']
    .forEach(
      id =>
        $(id).addEventListener(
          'input',
          () => {

            clearTimeout(
              inquiryTimer
            );


            inquiryTimer =
              setTimeout(
                () =>
                  loadInquiry(true),
                250
              );

          }
        )
    );


  $('#inquiryPrev').onclick =
    () => {

      if(inquiryPage > 0){

        inquiryPage--;

        loadInquiry(false);

      }

    };


  $('#inquiryNext').onclick =
    () => {

      const pages =
        Math.ceil(
          inquiryTotal /
          PAGE_SIZE
        );


      if(
        inquiryPage <
        pages - 1
      ){

        inquiryPage++;

        loadInquiry(false);

      }

    };


  // تحديث بيانات الاستعلام فقط بدون عمل Refresh للصفحة
  $('#refreshInquiry').onclick =
    async () => {

      const btn = $('#refreshInquiry');

      if(btn.disabled)
        return;

      btn.disabled = true;

      const oldText = btn.textContent;

      btn.textContent = '⟳ جاري التحديث...';

      try{

        await loadInquiry(false);

        toast('تم تحديث بيانات الاستعلام');

      }catch(err){

        console.error(err);

        toast('تعذر تحديث الاستعلام');

      }finally{

        btn.disabled = false;

        btn.textContent = oldText;

      }

    };


  /* =====================================================
     ESCAPE HTML
  ===================================================== */

  const esc = s =>
    String(
      s ?? '—'
    )
      .replace(
        /[&<>'"]/g,
        c =>
          ({
            '&':'&amp;',
            '<':'&lt;',
            '>':'&gt;',
            "'":'&#39;',
            '"':'&quot;'
          }[c])
      );


  /* =====================================================
     REQUEST KEY/VALUE
  ===================================================== */

  function requestKV(
    label,
    value
  ){

    const raw =
      String(
        value ?? ''
      ).trim();


    const shown =
      raw || '—';


    return `

      <div class="kv">

        <small>
          ${esc(label)}
        </small>

        <div class="kv-value">
          ${esc(shown)}
        </div>

        ${
          raw
            ? `
              <button
                type="button"
                class="kv-copy"
                data-copy="${encodeURIComponent(raw)}"
                title="نسخ"
                aria-label="نسخ ${esc(label)}"
              >
                ⧉
              </button>
            `
            : ''
        }

      </div>

    `;

  }


  /* =====================================================
     PENDING COUNT
  ===================================================== */

  async function loadPendingCount(){

    if(currentRole !== 'admin')
      return;


    const {
      count,
      error
    } =
      await sb
        .from('requests')
        .select(
          'id',
          {
            count:'exact',
            head:true
          }
        )
        .eq(
          'status',
          'pending'
        );


    if(error)
      return;


    setPendingCount(
      count || 0
    );

  }


  function setPendingCount(count){

    const n =
      Number(count) || 0;


    [
      '#requestsCount'
    ]
      .forEach(
        sel => {

          const el =
            $(sel);

          if(!el)
            return;


          el.textContent =
            n;


          el.classList.toggle(
            'zero',
            n === 0
          );

        }
      );

  }


  /* =====================================================
     ADMIN REQUESTS
  ===================================================== */

  async function loadRequests(
    resetPage = true
  ){

    if(currentRole !== 'admin')
      return switchPage('home');


    if(resetPage)
      requestsPage = 0;


    const {
      data,
      error,
      count
    } =
      await sb
        .from('requests')
        .select(
          '*',
          {
            count:'exact'
          }
        )
        .eq(
          'status',
          'pending'
        )
        .order(
          'created_at',
          {
            ascending:true
          }
        )
        .range(
          requestsPage * PAGE_SIZE,
          (requestsPage + 1) * PAGE_SIZE - 1
        );


    if(error)
      return toast(
        'تعذر تحميل الطلبات'
      );


    const list =
      data || [];


    requestsTotal =
      count || 0;


    setPendingCount(
      requestsTotal
    );


    $('#requestsEmpty')
      .classList
      .toggle(
        'hidden',
        requestsTotal > 0
      );


    const pages =
      Math.max(
        1,
        Math.ceil(
          requestsTotal /
          PAGE_SIZE
        )
      );


    $('#requestsPageInfo')
      .textContent =
      `صفحة ${requestsPage + 1} من ${pages}`;


    $('#requestsPrev')
      .disabled =
      requestsPage === 0;


    $('#requestsNext')
      .disabled =
      requestsPage >= pages - 1 ||
      requestsTotal === 0;


    $('#requestsList')
      .innerHTML =
      list
        .map(
          x => `

            <article
              class="request-card"
            >

              <div class="request-top">

                <div>

                  <h3>

                    ${esc(x.full_name)}

                    <span class="badge pending">
                      #${esc(x.serial_no || '—')}
                    </span>

                  </h3>

                  <div class="muted">
                    أُرسل ${arDate(x.created_at)}
                  </div>

                </div>


                <div class="form-actions">

                  <button
                    class="btn success"
                    onclick="approveRequest('${x.id}')"
                  >
                    تم
                  </button>


                  <button
                    class="btn danger"
                    onclick="rejectRequest('${x.id}')"
                  >
                    إلغاء مع السبب
                  </button>


                  <button
                    class="btn ghost"
                    onclick="openAdminDetails('${x.id}')"
                  >
                    كل البيانات
                  </button>

                </div>

              </div>


              <div class="request-grid">

                ${requestKV('الاسم رباعي',x.full_name)}

                ${requestKV('اسم الأم',x.mother_name)}

                ${requestKV('الرقم القومي',x.national_id)}

                ${requestKV('رقم المصنع',x.factory_number)}

                ${requestKV('رقم الهاتف',x.phone)}

                ${requestKV(
                  'دفع كام',
                  x.paid_amount === null
                    ? ''
                    : Number(
                        x.paid_amount
                      ).toLocaleString('ar-EG')
                )}

                ${requestKV(
                  'المتبقي',
                  x.remaining_amount === null
                    ? ''
                    : Number(
                        x.remaining_amount
                      ).toLocaleString('ar-EG')
                )}

                ${requestKV(
                  'سبب الحالة',
                  x.case_type
                )}

                ${requestKV(
                  'تاريخ الإرسال',
                  arDate(x.created_at)
                )}

                ${requestKV(
                  'عدد الصور',
                  normalizeImageUrls(x.image_urls, x.image_url || '').length
                )}

              </div>


              ${renderAdminImages(x)}

            </article>

          `
        )
        .join('');

  }


  function normalizeImageUrls(value, fallbackUrl = ''){

    if(Array.isArray(value))
      return value.filter(Boolean).map(v => String(v));

    if(typeof value === 'string'){
      const raw = value.trim();
      if(!raw) return fallbackUrl ? [fallbackUrl] : [];

      try{
        const parsed = JSON.parse(raw);
        if(Array.isArray(parsed))
          return parsed.filter(Boolean).map(v => String(v));
        if(typeof parsed === 'string' && parsed.trim())
          return [parsed.trim()];
      }catch(_){}

      return [raw];
    }

    return fallbackUrl ? [String(fallbackUrl)] : [];
  }


  function renderAdminImages(x){

    const urls =
      normalizeImageUrls(
        x.image_urls,
        x.image_url || ''
      );


    return `

      <div
        class="field"
        style="margin-top:14px"
      >

        <label>
          صور الطلب ${urls.length ? `(${urls.length})` : ''}
        </label>

        ${urls.length ? `
          <div class="details-photo-grid">

            ${urls.map((u,i) => `
              <div class="details-photo-card">
                <img
                  src="${esc(u)}"
                  alt="صورة ${i+1}"
                  loading="lazy"
                  onerror="this.closest('.details-photo-card').classList.add('image-load-error')"
                >

                <div class="details-photo-actions">
                  <button
                    class="btn ghost"
                    type="button"
                    onclick="downloadImage('${encodeURIComponent(u)}','${x.serial_no || 'request'}-${i+1}')"
                  >
                    حفظ
                  </button>
                </div>
              </div>
            `).join('')}

          </div>

          <button
            class="btn primary"
            type="button"
            onclick="downloadAllImages('${x.id}')"
          >
            ⬇ حفظ كل الصور
          </button>
        ` : `
          <div class="empty" style="padding:22px;border:1px dashed #315b7d;border-radius:14px;background:#071521">
            لا توجد صور مرفوعة لهذا الطلب
          </div>
        `}

      </div>

    `;
  }


  $('#requestsPrev').onclick =
    () => {

      if(requestsPage > 0){

        requestsPage--;

        loadRequests(false);

      }

    };


  $('#requestsNext').onclick =
    () => {

      const pages =
        Math.ceil(
          requestsTotal /
          PAGE_SIZE
        );


      if(
        requestsPage <
        pages - 1
      ){

        requestsPage++;

        loadRequests(false);

      }

    };


  /* =====================================================
     COPY BUTTON
  ===================================================== */

  $('#requestsList')
    .addEventListener(
      'click',
      async e => {

        const btn =
          e.target.closest(
            '.kv-copy'
          );


        if(!btn)
          return;


        e.stopPropagation();


        const value =
          decodeURIComponent(
            btn.dataset.copy || ''
          );


        try{

          await navigator.clipboard
            .writeText(value);

        }catch(err){

          const ta =
            document.createElement(
              'textarea'
            );

          ta.value =
            value;

          document.body.appendChild(
            ta
          );

          ta.select();

          document.execCommand(
            'copy'
          );

          ta.remove();

        }


        btn.classList.add(
          'copied'
        );

        btn.textContent =
          '✓';


        toast(
          'تم نسخ البيانات'
        );


        setTimeout(
          () => {

            btn.classList.remove(
              'copied'
            );

            btn.textContent =
              '⧉';

          },
          900
        );

      }
    );


  $('#refreshRequests').onclick =
    async () => {

      const btn = $('#refreshRequests');

      if(btn.disabled)
        return;

      btn.disabled = true;

      const oldText = btn.textContent;

      btn.textContent = '⟳ جاري التحديث...';

      try{

        await loadRequests(true);

        toast('تم تحديث الطلبات');

      }catch(err){

        console.error(err);

        toast('تعذر تحديث الطلبات');

      }finally{

        btn.disabled = false;

        btn.textContent = oldText;

      }

    };


  /* =====================================================
     APPROVE
  ===================================================== */

  window.approveRequest =
    async id => {

      const {
        error
      } =
        await sb.rpc(
          'admin_review_request',
          {
            p_request_id:id,
            p_action:'done',
            p_reason:null
          }
        );


      if(error)
        return toast(
          error.message
        );


      toast(
        'تم اعتماد الطلب'
      );


      await loadRequests();

      await loadPendingCount();

    };


  /* =====================================================
     REJECT
  ===================================================== */

  window.rejectRequest =
    async id => {

      showModal(
        'إلغاء الطلب',
        `

          <div class="field">

            <label>
              سبب الإلغاء *
            </label>

            <textarea
              id="rejectReason"
              class="textarea"
              placeholder="اكتب السبب بوضوح"
            ></textarea>

          </div>


          <div
            class="form-actions"
            style="margin-top:14px"
          >

            <button
              class="btn danger"
              id="sendReject"
            >
              إرسال الإلغاء
            </button>

            <button
              class="btn ghost"
              id="cancelReject"
            >
              رجوع
            </button>

          </div>

        `
      );


      $('#cancelReject').onclick =
        closeModal;


      $('#sendReject').onclick =
        async () => {

          const reason =
            $('#rejectReason')
              .value
              .trim();


          if(!reason)
            return toast(
              'اكتب سبب الإلغاء'
            );


          const {
            error
          } =
            await sb.rpc(
              'admin_review_request',
              {
                p_request_id:id,
                p_action:'rejected',
                p_reason:reason
              }
            );


          if(error)
            return toast(
              error.message
            );


          closeModal();


          toast(
            'تم إلغاء الطلب وتسجيل السبب'
          );


          await loadRequests();

          await loadPendingCount();

        };

    };


  /* =====================================================
     DETAILS
  ===================================================== */

  window.openAdminDetails =
    async id => {

      const {
        data,
        error
      } =
        await sb
          .from('requests')
          .select('*')
          .eq('id',id)
          .single();


      if(error)
        return toast(
          'تعذر تحميل البيانات'
        );


      renderDetails(
        data,
        false
      );

    };


  function openDetails(id){

    const x =
      allRequests.find(
        r =>
          String(r.id) ===
          String(id)
      );


    if(x)
      renderDetails(
        x,
        true
      );

  }


  function showModal(
    title,
    html
  ){

    $('#modalTitle')
      .textContent =
      title;

    $('#modalContent')
      .innerHTML =
      html;

    $('#modal')
      .classList
      .remove('hidden');

  }


  function closeModal(){

    $('#modal')
      .classList
      .add('hidden');

  }


  $('#closeModal').onclick =
    closeModal;


  $('#modal')
    .addEventListener(
      'click',
      e => {

        if(e.target.id === 'modal')
          closeModal();

      }
    );


  /* =====================================================
     DETAILS RENDER
  ===================================================== */

  function renderDetails(
    x,
    publicView
  ){

    const fields = [

      ['الترتيب',
        '#' + (x.serial_no ?? '—')
      ],

      ['الاسم',
        x.full_name
      ],

      ['اسم الأم',
        x.mother_name
      ],

      ['الرقم القومي',
        x.national_id
      ],

      ['رقم المصنع',
        x.factory_number
      ],

      ['الهاتف',
        x.phone
      ],

      ['دفع كام',
        x.paid_amount
      ],

      ['المتبقي',
        x.remaining_amount
      ],

      ['سبب الحالة',
        x.case_type
      ],

      ['المكتب',
        x.office_name
      ],

      ['سبب الفصل',
        x.separation_reason
      ],

      ['سبب الضم',
        x.merge_reason
      ],

      ['الاسم المرتبط بالضم',
        x.related_name
      ],

      ['الرقم القومي المرتبط',
        x.related_national_id
      ],

      ['المحافظة الحالية',
        x.from_governorate
      ],

      ['المحافظة الجديدة',
        x.to_governorate
      ],

      ['تاريخ الإرسال',
        arDate(x.created_at)
      ],

      ['تاريخ الموافقة/الإلغاء',
        arDate(x.reviewed_at)
      ],

      ['الأدمن الذي راجع الطلب',
        x.reviewed_by_name || '—'
      ],

      ['المراجعة',
        x.status === 'done'
          ? 'تم'
          : x.status === 'rejected'
            ? 'ملغي'
            : 'قيد المراجعة'
      ]

    ];


    const reason =
      x.rejection_reason
        ? `

          <div
            class="field"
            style="margin-top:16px"
          >

            <label>
              سبب الإلغاء من الأدمن
            </label>

            <textarea
              class="textarea"
              readonly
            >${esc(x.rejection_reason)}</textarea>

          </div>

        `
        : '';


    const urls =
      normalizeImageUrls(x.image_urls, x.image_url || '')


    const photos =
      urls.length
        ? `

          <div
            class="field"
            style="margin-bottom:18px"
          >

            <div
              class="panel-head"
              style="margin-bottom:10px"
            >

              <label>
                الصور (${urls.length})
              </label>


              ${
                currentRole === 'admin'
                  ? `
                    <button
                      class="btn primary"
                      type="button"
                      id="downloadAllModalBtn"
                    >
                      ⬇ حفظ كل الصور
                    </button>
                  `
                  : ''
              }

            </div>


            <div class="details-photo-grid">

              ${urls
                .map(
                  (u,i) => `

                    <div class="details-photo-card">

                      <img
                        src="${esc(u)}"
                        alt="صورة ${i+1}"
                      >


                      <div class="details-photo-actions">

                        <button
                          class="btn ghost"
                          type="button"
                          onclick="downloadImage('${encodeURIComponent(u)}','${x.serial_no || 'request'}-${i+1}')"
                        >
                          حفظ
                        </button>

                      </div>

                    </div>

                  `
                )
                .join('')}

            </div>

          </div>

        `
        : '';


    const edit =
      publicView

        ? `

          <div
            class="form-actions"
            style="margin-top:16px"
          >

            <button
              class="btn primary"
              type="button"
              id="editReqBtn"
            >
              تعديل وإعادة إرسال
            </button>


            ${
              currentRole === 'admin'
                ? `
                  <button
                    class="btn danger"
                    id="deleteReqBtn"
                  >
                    حذف البيانات
                  </button>
                `
                : ''
            }


            <button
              class="btn ghost"
              id="exitDetails"
            >
              إلغاء
            </button>

          </div>

        `

        : `

          <div
            class="form-actions"
            style="margin-top:16px"
          >

            <button
              class="btn danger"
              id="deleteReqBtn"
            >
              حذف البيانات
            </button>

            <button
              class="btn ghost"
              id="exitDetails"
            >
              إغلاق
            </button>

          </div>

        `;


    showModal(
      'تفاصيل الطلب',

      `

        ${photos}


        <div class="details-grid">

          ${
            fields
              .filter(
                f =>
                  f[1] !== null &&
                  f[1] !== undefined &&
                  f[1] !== ''
              )
              .map(
                f => `

                  <div class="kv">

                    <small>
                      ${esc(f[0])}
                    </small>

                    <div class="kv-value">
                      ${esc(f[1])}
                    </div>

                  </div>

                `
              )
              .join('')
          }

        </div>


        ${reason}

        ${edit}

      `
    );


    $('#exitDetails').onclick =
      closeModal;


    $('#deleteReqBtn').onclick =
      () =>
        deleteRequest(x);


    if($('#downloadAllModalBtn')){

      $('#downloadAllModalBtn').onclick =
        () =>
          downloadAllImages(x.id);

    }


    if(
      publicView &&
      $('#editReqBtn')
    ){

      $('#editReqBtn').onclick = event => {
        event.preventDefault();
        event.stopPropagation();
        try{
          startEdit(x);
          if(editingId){
            toast('تم فتح نموذج التعديل — عدّل البيانات ثم اضغط إرسال التعديل للأدمن.');
          }
        }catch(err){
          console.error('Open edit form failed:', err);
          toast('تعذر فتح نموذج التعديل: ' + (err?.message || 'حاول مرة أخرى'));
        }
      };

    }

  }


  /* =====================================================
     DOWNLOAD IMAGE
  ===================================================== */

  window.downloadImage =
    async function(
      encoded,
      name
    ){

      try{

        const url =
          decodeURIComponent(
            encoded
          );


        const r =
          await fetch(url);


        if(!r.ok)
          throw new Error();


        const blob =
          await r.blob();


        const objectUrl =
          URL.createObjectURL(blob);


        const a =
          document.createElement('a');


        a.href =
          objectUrl;


        a.download =
          `${name}.jpg`;


        document.body.appendChild(a);

        a.click();

        a.remove();


        setTimeout(
          () =>
            URL.revokeObjectURL(
              objectUrl
            ),
          1000
        );


      }catch(e){

        window.open(
          decodeURIComponent(encoded),
          '_blank'
        );


        toast(
          'فتح الصورة للحفظ اليدوي'
        );

      }

    };


  /* =====================================================
     DOWNLOAD ALL
  ===================================================== */

  window.downloadAllImages =
    async function(id){

      const {
        data,
        error
      } =
        await sb
          .from('requests')
          .select(
            'serial_no,image_urls'
          )
          .eq('id',id)
          .single();


      if(error)
        return toast(
          'تعذر تحميل الصور'
        );


      const urls =
        normalizeImageUrls(data.image_urls, data.image_url || '')


      if(!urls.length)
        return toast(
          'لا توجد صور'
        );


      for(
        let i = 0;
        i < urls.length;
        i++
      ){

        await downloadImage(
          encodeURIComponent(
            urls[i]
          ),
          `${data.serial_no || 'request'}-${i+1}`
        );

      }


      toast(
        'تم تجهيز الصور للحفظ'
      );

    };


  /* =====================================================
     DELETE REQUEST
  ===================================================== */

  async function deleteRequest(x){

    if(currentRole !== 'admin')
      return toast(
        'الحذف متاح للأدمن فقط'
      );


    if(
      !confirm(
        `هل أنت متأكد من حذف بيانات ${x.full_name} نهائيًا؟`
      )
    )
      return;


    const {
      error
    } =
      await sb
        .from('requests')
        .delete()
        .eq('id',x.id);


    if(error)
      return toast(
        'تعذر حذف البيانات: ' +
        error.message
      );


    /*
      حذف الصور من Storage
    */

    try{

      await removeStorageUrls(
        normalizeImageUrls(x.image_urls, x.image_url || '')
      );

    }catch(_){}


    closeModal();


    toast(
      'تم حذف بيانات الشخص نهائيًا'
    );


    loadInquiry(true);

    loadPendingCount();


    if(
      !$('#requestsPage')
        .classList
        .contains('hidden')
    ){

      loadRequests(true);

    }

  }


  /* =====================================================
     EDIT REQUEST
  ===================================================== */

  function startEdit(x){

    editingId =
      x.id;


    selectedImageFiles =
      [];


    existingImageUrls =
      normalizeImageUrls(x.image_urls, x.image_url || '');


    removedExistingImageUrls =
      [];


    closeModal();

    switchPage('add');

    const addHeading = $('#addPage .panel-head h2');
    const addDescription = $('#addPage .panel-head .muted');
    if(addHeading) addHeading.textContent = 'تعديل الطلب وإرساله للأدمن';
    if(addDescription){ addDescription.textContent = 'عدّل البيانات المطلوبة ثم اضغط إرسال التعديل ليصل للأدمن للمراجعة.'; addDescription.classList.add('edit-mode-note'); }
    const submitButton = $('#submitRequestBtn');
    if(submitButton) submitButton.textContent = 'إرسال التعديل للأدمن';

    $('#fullName').value =
      x.full_name || '';


    $('#motherName').value =
      x.mother_name || '';


    $('#nationalId').value =
      x.national_id || '';


    $('#factoryNumber').value =
      x.factory_number || '';


    $('#phone').value =
      x.phone || '';


    $('#paidAmount').value =
      x.paid_amount ?? '';


    $('#remainingAmount').value =
      x.remaining_amount ?? '';


    $('#caseType').value =
      x.case_type || '';


    renderDynamic();


    if($('#officeName'))
      $('#officeName').value =
        x.office_name || '';


    if($('#separationReason'))
      $('#separationReason').value =
        x.separation_reason || '';


    if($('#mergeReason'))
      $('#mergeReason').value =
        x.merge_reason || '';


    if($('#relatedName'))
      $('#relatedName').value =
        x.related_name || '';


    if($('#relatedNationalId'))
      $('#relatedNationalId').value =
        x.related_national_id || '';


    if($('#fromGovernorate'))
      $('#fromGovernorate').value =
        x.from_governorate || '';


    if($('#toGovernorate'))
      $('#toGovernorate').value =
        x.to_governorate || '';


    renderSelectedImages();


    window.scrollTo({
      top:0,
      behavior:'smooth'
    });

  }


  /* =====================================================
     REALTIME - INSIDE SITE ONLY
     لا يوجد Push ولا VAPID
  ===================================================== */

  function notifyAdminNewRequest(row){

    if(currentRole !== 'admin')
      return;


    $('#requestNotifyDot')
      .classList
      .remove('hidden');


    toast(
      `🔔 طلب جديد من ${row?.full_name || 'مستخدم'}${
        row?.phone
          ? ' — ' + row.phone
          : ''
      }`
    );

  }


  function startRequestRealtime(){

    if(
      requestChannel ||
      currentRole !== 'admin'
    )
      return;


    requestChannel =
      sb
        .channel(
          'pending-requests-live-' +
          crypto.randomUUID()
        )


        .on(
          'postgres_changes',
          {
            event:'INSERT',
            schema:'public',
            table:'requests',
            filter:'status=eq.pending'
          },

          payload => {

            const now =
              Date.now();


            /*
              منع إشعارين لنفس الحدث
            */

            if(
              now -
              lastRealtimeNotice <
              800
            )
              return;


            lastRealtimeNotice =
              now;


            notifyAdminNewRequest(
              payload.new
            );


            scheduleRealtimeRefresh(true);

          }
        )


        .on(
          'postgres_changes',
          {
            event:'UPDATE',
            schema:'public',
            table:'requests'
          },

          () => {

            scheduleRealtimeRefresh(false);

          }
        )


        .on(
          'postgres_changes',
          {
            event:'DELETE',
            schema:'public',
            table:'requests'
          },

          () => {

            loadPendingCount();


            if(
              !$('#requestsPage')
                .classList
                .contains('hidden')
            ){

              loadRequests();

            }

          }
        )


        .subscribe();

  }


  /* =====================================================
     RESTORE ADMIN SESSION
  ===================================================== */

  (async () => {

    try{
      const initialRoute = parseRoute();
      if(initialRoute.role === 'guest'){
        await enterApp('guest', initialRoute.page === 'requests' ? 'home' : initialRoute.page, {replace:true});
      }

      const {
        data
      } =
        await sb.auth.getSession();


      if(
        data &&
        data.session
      ){

        const {
          data: p
        } =
          await sb
            .from('admin_profiles')
            .select('user_id')
            .eq(
              'user_id',
              data.session.user.id
            )
            .maybeSingle();


        if(p){
          const wanted = parseRoute();
          await enterApp('admin', wanted.role === 'admin' ? wanted.page : 'home', {replace:true});
        }else if(initialRoute.role === 'admin'){
          await sb.auth.signOut();
          history.replaceState({page:'login'},'','/login');
        }

      }else if(initialRoute.role === 'admin'){
        history.replaceState({page:'login'},'','/login');
      }

    }catch(e){

      console.warn(
        'Session restore failed',
        e
      );

    }

  })();
