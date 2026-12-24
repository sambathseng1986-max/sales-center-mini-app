/* Demo: runs the real backend (backend/Code.gs) in the browser on made-up sample data.
   Nothing is saved or sent. Loaded only when API_URL is empty or the address ends in ?demo */
(function () {
  let clock = null;
  window.startDemo = function (compile) {
    const gas = window.makeGas(), P = {
      customer: { id: '900', name: 'Sample Customer', username: 'sample_customer' },
      staff: { id: '101', name: 'Sreymom (sample)', username: '' },
      outlet_manager: { id: '102', name: 'Dara (sample)', username: '' },
      dept_manager: { id: '103', name: 'Bopha (sample)', username: '' },
      top_management: { id: '104', name: 'Vuthy (sample)', username: '' },
      admin: { id: '105', name: 'Admin (sample)', username: '' }
    };
    let caller = null;
    const B = compile(gas, () => caller, () => (clock ? new Date(clock) : new Date()));
    B.setup();
    const call = (who, action, data) => {
      caller = typeof who === 'string' ? P[who] : who;
      const r = JSON.parse(B.doPost({ postData: { contents: JSON.stringify(Object.assign({ action, initData: 'demo' }, data)) } }));
      if (!r.ok) throw new Error(r.error);
      return r;
    };
    const DAY = 864e5, t0 = Date.now(), at = (d, h) => clock = t0 - d * DAY + (h || 0) * 36e5;

    at(80); call('admin', 'joinTeam');
    [['staff', 'staff', 'Toul Kork', ''], ['outlet_manager', 'outlet_manager', 'Toul Kork', ''], ['dept_manager', 'dept_manager', '', 'Purchasing'], ['top_management', 'top_management', '', '']]
      .forEach(([k, role, outlet, department]) => { call(k, 'joinTeam'); call('admin', 'saveMember', { id: P[k].id, role, outlet, department, active: true }); });
    call({ id: '106', name: 'Chenda (sample)', username: '' }, 'joinTeam', { outlet: 'Toul Kork' });

    // [days ago, outlet, category, message, topic, how far it got, days to solve, stars]
    const S = [
      [62, 'Toul Kork', 'Complaint', 'I waited almost 25 minutes at the cashier on Sunday evening with my baby.', 'Long wait at cashier', 'closed', 3, 4],
      [58, 'Siem Reap', 'Product Issue', 'The milk powder tin was dented when I opened the bag at home.', 'Expired or damaged product', 'closed', 2, 5],
      [55, 'Baby Outlet App', 'Service Issue', 'My order arrived two days later than promised.', 'Delivery delay', 'closed', 5, 3],
      [50, 'Chbar Ampov', 'Suggestion', 'សូមបន្ថែមកន្លែងលេងតូចមួយសម្រាប់កុមារ ពេលឪពុកម្ដាយកំពុងទិញទំនិញ។', 'Parking or facilities', 'closed', 12, 5],
      [44, 'Toul Kork', 'Compliment', 'The staff helped me choose a car seat and carried it to my car. Thank you!', 'Staff praise', 'closed', 1, 5],
      [40, 'Koh Norea', 'Product Issue', '新生儿纸尿裤这周又缺货了。', 'Out of stock', 'closed', 6, 3],
      [36, 'Baby Outlet App', 'Complaint', 'I received size M diapers but I ordered size L.', 'Wrong or missing item', 'closed', 2, 4],
      [33, 'Vimean Ekreach', 'Service Issue', 'Nobody could tell me how the exchange policy works.', 'Return or exchange', 'closed', 4, 4],
      [29, 'Toul Kork', 'Service Issue', 'Only one cashier open at 6 PM, the line was very long.', 'Long wait at cashier', 'closed', 3, 4],
      [26, 'Chroy Changvar', 'Suggestion', 'Send new promotions by Telegram so we do not miss them.', 'Price or promotion', 'closed', 9, 5],
      [22, 'Baby Outlet App', 'Service Issue', 'The driver did not call before delivery and I was not home.', 'Delivery delay', 'closed', 3, 4],
      [19, 'Siem Reap', 'Complaint', 'The price on the shelf was different from the price at the cashier.', 'Price or promotion', 'closed', 2, 5],
      [16, 'Krong Takhmau', 'Product Issue', 'The stage 2 formula I always buy is not available.', 'Out of stock', 'closed', 4, 4],
      [13, 'Toul Kork', 'Product Issue', 'The baby bottle leaks from the cap.', 'Product quality', 'resolved', 3],
      [12, 'Koh Norea', 'Product Issue', 'ក្រដាសសើមប្រូម៉ូសិនអស់តាំងពីថ្ងៃដំបូង។', 'Out of stock', 'progress'],
      [9, 'Baby Outlet App', 'Complaint', 'ការដឹកជញ្ជូនយឺតជាលើកទីពីរហើយ។ សូមពិនិត្យក្រុមដឹកជញ្ជូនផង។', 'Delivery delay', 'progress'],
      [8, 'Chamkar Doung', 'Service Issue', 'បន្ទប់ប្តូរខោទឹកនោមមិនស្អាតទេ។', 'Store cleanliness', 'resolved', 2],
      [7, 'Veng Sreng', 'Product Issue', '找不到 XL 码的拉拉裤。', 'Out of stock', 'review'],
      [6, 'Toul Kork', 'Complaint', 'រង់ចាំយូរនៅបេឡាករម្ដងទៀត។ បេឡាពីរបិទ។', 'Long wait at cashier', 'progress'],
      [4, 'Stop Bokor', 'Suggestion', 'It would be great to have a breastfeeding room.', 'Parking or facilities', 'review'],
      [3, 'Angkor Phnom Penh', 'Service Issue', 'ចំណតពិបាករកនៅចុងសប្ដាហ៍ សូមមានអ្នកជួយ។', 'Parking or facilities', 'review'],
      [2, 'Baby Outlet App', 'Service Issue', 'The app shows an item in stock but it was cancelled after I paid.', '', 'new'],
      [1, 'Siem Reap', 'Compliment', 'បុគ្គលិករួសរាយណាស់ ពួកគេចាំឈ្មោះកូនស្រីខ្ញុំ។', '', 'new']
    ];
    const share = (who, phone_number) => call(who, 'hello', { lang: 'km', contact: JSON.stringify({ contact: JSON.stringify({ user_id: who.id, phone_number }) }) });
    const step = (ref, status, text) => call('top_management', 'setStatus', { ref, status, text });
    S.forEach(([d, outlet, category, message, topic, how, days, stars], i) => {
      const cust = { id: String(500 + i), name: 'Customer ' + (i + 1), username: '' };
      at(d); if (i % 3 === 0) share(cust, '8551255501' + (10 + i));
      const ref = call(cust, 'submit', { outlet, message, private: i % 7 === 5, lang: 'km' }).ref;
      if (how === 'new') return;
      at(d, 5); call('top_management', 'assign', Object.assign({ ref, topic, category }, call('top_management', 'case', { ref }).case.owner_id ? {} : { owner_id: P.top_management.id }));
      step(ref, 'Under Review', '');
      if (how === 'review') return;
      at(d - 0.7); step(ref, 'In Progress', 'យើងកំពុងពិនិត្យរឿងនេះជាមួយក្រុមការងារ។');
      if (how === 'progress') return;
      at(d - days); step(ref, 'Resolved', 'បានដោះស្រាយ និងណែនាំក្រុមការងារហើយ។');
      if (how === 'closed') { at(d - days, 6); call(cust, 'confirm', { ref, solved: true, rating: stars, text: '' }); }
    });

    // The demo customer's own feedback, with a full history.
    share(P.customer, '85512555199');
    at(5); let ref = call('customer', 'submit', { outlet: 'Toul Kork', message: 'ខ្ញុំសុំជំនួយរកគ្រឿងរទេះរុញកូន ហើយរង់ចាំយូរណាស់។ បុគ្គលិករវល់នៅបេឡាករ។', lang: 'km' }).ref;
    at(4.8); call('outlet_manager', 'assign', { ref, category: 'Service Issue', topic: 'Long wait at cashier' });
    call('outlet_manager', 'setStatus', { ref, status: 'Under Review', text: 'ខ្ញុំកំពុងពិនិត្យមើលអ្វីដែលបានកើតឡើងនៅថ្ងៃនោះ។' });
    at(4); call('outlet_manager', 'addTask', { ref, text: 'ទូរស័ព្ទទៅអតិថិជនអំពីគ្រឿងរទេះរុញ', assignee_id: P.staff.id, due: '' });
    call('outlet_manager', 'addEvent', { ref, kind: 'internal', text: 'បុគ្គលិក ២ ក្នុងចំណោម ៥ នាក់សម្រាកក្នុងពេលតែមួយ។ ត្រូវប្តូរកាលវិភាគសម្រាក។' });
    at(3); call('outlet_manager', 'addEvent', { ref, kind: 'action', text: 'កាលវិភាគសម្រាកថ្មី៖ ត្រូវមានម្នាក់យ៉ាងតិចនៅកន្លែងលក់ពីម៉ោង ៥ ដល់ ៨ យប់។' });
    call('outlet_manager', 'setStatus', { ref, status: 'In Progress', text: 'យើងកំពុងប្តូរកាលវិភាគពេលល្ងាច ដើម្បីឱ្យមានអ្នកជួយជានិច្ច។' });
    at(2.5); call('customer', 'reply', { ref, text: 'អរគុណ។ ខ្ញុំនៅតែត្រូវការគ្រឿងរទេះរុញនោះ។' });
    at(2); call('outlet_manager', 'addEvent', { ref, kind: 'public', text: 'គ្រឿងរទេះរុញរបស់អ្នកមានហើយ។ សូមមកយកនៅសាខាទួលគោកគ្រប់ពេល។' });
    at(11); ref = call('customer', 'submit', { outlet: 'Baby Outlet App', message: 'សូមបង្ហាញថ្ងៃផុតកំណត់នៃម្សៅទឹកដោះគោនៅក្នុងកម្មវិធី។', lang: 'km' }).ref;
    at(10); call('top_management', 'assign', { ref, category: 'Suggestion', topic: 'Product quality', owner_id: P.top_management.id });
    step(ref, 'In Progress', 'ជាគំនិតល្អ។ យើងកំពុងបន្ថែមវានៅលើទំព័រផលិតផល។');
    at(1); step(ref, 'Resolved', 'ឥឡូវនេះថ្ងៃផុតកំណត់បង្ហាញនៅលើទំព័រម្សៅទឹកដោះគោទាំងអស់។');
    clock = null;
    return { api: async (persona, action, data) => call(persona, action, JSON.parse(JSON.stringify(data || {}))) };
  };
})();
