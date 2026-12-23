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
    call({ id: '106', name: 'Chenda (sample)', username: '' }, 'joinTeam');

    // [days ago, outlet, category, message, topic, how far it got, days to solve, stars]
    const S = [
      [62, 'Toul Kork', 'Complaint', 'I waited almost 25 minutes at the cashier on Sunday evening with my baby.', 'Long wait at cashier', 'closed', 3, 4],
      [58, 'Siem Reap', 'Product Issue', 'The milk powder tin was dented when I opened the bag at home.', 'Expired or damaged product', 'closed', 2, 5],
      [55, 'Online', 'Service Issue', 'My order arrived two days later than promised.', 'Delivery delay', 'closed', 5, 3],
      [50, 'Chbar Ampov', 'Suggestion', 'Please add a small play corner for children while parents shop.', 'Parking or facilities', 'closed', 12, 5],
      [44, 'Toul Kork', 'Compliment', 'The staff helped me choose a car seat and carried it to my car. Thank you!', 'Staff praise', 'closed', 1, 5],
      [40, 'Koh Norea', 'Product Issue', 'Newborn diapers were out of stock again this week.', 'Out of stock', 'closed', 6, 3],
      [36, 'Online', 'Complaint', 'I received size M diapers but I ordered size L.', 'Wrong or missing item', 'closed', 2, 4],
      [33, 'Vimean Ekreach', 'Service Issue', 'Nobody could tell me how the exchange policy works.', 'Return or exchange', 'closed', 4, 4],
      [29, 'Toul Kork', 'Service Issue', 'Only one cashier open at 6 PM, the line was very long.', 'Long wait at cashier', 'closed', 3, 4],
      [26, 'Chroy Changvar', 'Suggestion', 'Send new promotions by Telegram so we do not miss them.', 'Price or promotion', 'closed', 9, 5],
      [22, 'Online', 'Service Issue', 'The driver did not call before delivery and I was not home.', 'Delivery delay', 'closed', 3, 4],
      [19, 'Siem Reap', 'Complaint', 'The price on the shelf was different from the price at the cashier.', 'Price or promotion', 'closed', 2, 5],
      [16, 'Krong Takhmau', 'Product Issue', 'The stage 2 formula I always buy is not available.', 'Out of stock', 'closed', 4, 4],
      [13, 'Toul Kork', 'Product Issue', 'The baby bottle leaks from the cap.', 'Product quality', 'resolved', 3],
      [12, 'Koh Norea', 'Product Issue', 'Wet wipes on promotion were sold out on the first day.', 'Out of stock', 'progress'],
      [9, 'Online', 'Complaint', 'Second time my delivery is late. Please check your delivery team.', 'Delivery delay', 'progress'],
      [8, 'Chamkar Doung', 'Service Issue', 'The changing room was not clean.', 'Store cleanliness', 'resolved', 2],
      [7, 'Veng Sreng', 'Product Issue', 'I could not find any size XL diaper pants.', 'Out of stock', 'review'],
      [6, 'Toul Kork', 'Complaint', 'Waited a long time at the cashier again. Two counters were closed.', 'Long wait at cashier', 'progress'],
      [4, 'Stop Bokor', 'Suggestion', 'It would be great to have a breastfeeding room.', 'Parking or facilities', 'review'],
      [3, 'Angkor Phnom Penh', 'Service Issue', 'Parking is difficult on weekends, please have someone help.', 'Parking or facilities', 'review'],
      [2, 'Online', 'Service Issue', 'The website shows an item in stock but it was cancelled after I paid.', '', 'new'],
      [1, 'Siem Reap', 'Compliment', 'Very friendly team, they remembered my daughter\'s name.', '', 'new']
    ];
    const step = (ref, status, text) => call('top_management', 'setStatus', { ref, status, text });
    S.forEach(([d, outlet, category, message, topic, how, days, stars], i) => {
      const cust = { id: String(500 + i), name: 'Customer ' + (i + 1), username: '' };
      at(d); const ref = call(cust, 'submit', { outlet, category, message, private: i % 7 === 5, phone: i % 3 ? '' : '012 555 0' + (100 + i), lang: 'en' }).ref;
      if (how === 'new') return;
      at(d, 5); call('top_management', 'assign', Object.assign({ ref, topic }, call('top_management', 'case', { ref }).case.owner_id ? {} : { owner_id: P.top_management.id }));
      step(ref, 'Under Review', '');
      if (how === 'review') return;
      at(d - 0.7); step(ref, 'In Progress', 'We are checking this with the team.');
      if (how === 'progress') return;
      at(d - days); step(ref, 'Resolved', 'Thank you for telling us. We have fixed this and briefed the team.');
      if (how === 'closed') { at(d - days, 6); call(cust, 'confirm', { ref, solved: true, rating: stars, text: '' }); }
    });

    // The demo customer's own feedback, with a full history.
    at(5); let ref = call('customer', 'submit', { outlet: 'Toul Kork', category: 'Service Issue', message: 'I asked for help finding a stroller part and waited a long time. The staff were busy at the cashier.', phone: '012 555 0199', receipt: 'TK-20551', lang: 'en' }).ref;
    at(4.8); call('outlet_manager', 'assign', { ref, topic: 'Long wait at cashier' });
    call('outlet_manager', 'setStatus', { ref, status: 'Under Review', text: 'Thank you for telling us. I am checking what happened that day.' });
    at(4); call('outlet_manager', 'addTask', { ref, text: 'Call the customer about the stroller part', assignee_id: P.staff.id, due: '' });
    call('outlet_manager', 'addEvent', { ref, kind: 'internal', text: 'Two of five staff were on break at the same time. Need to change the break schedule.' });
    at(3); call('outlet_manager', 'addEvent', { ref, kind: 'action', text: 'New break schedule: at least one person stays on the sales floor from 5 to 8 PM.' });
    call('outlet_manager', 'setStatus', { ref, status: 'In Progress', text: 'We are changing our evening schedule so there is always someone on the floor to help.' });
    at(2.5); call('customer', 'reply', { ref, text: 'Thank you. I still need the stroller part, please.' });
    at(11); ref = call('customer', 'submit', { outlet: 'Online', category: 'Suggestion', message: 'Please show the expiry date of milk powder on the website.', lang: 'en' }).ref;
    at(10); call('top_management', 'assign', { ref, topic: 'Product quality', owner_id: P.top_management.id });
    step(ref, 'In Progress', 'Good idea. We are adding it to the product pages.');
    at(1); step(ref, 'Resolved', 'Expiry dates now show on all milk powder product pages.');
    clock = null;
    return { api: async (persona, action, data) => call(persona, action, JSON.parse(JSON.stringify(data || {}))) };
  };
})();
