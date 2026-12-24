import test from 'node:test';
import assert from 'node:assert/strict';
import { readText, familyOf, findItem, shortPlace } from '../src/rules.js';
import { evaluate, blankJob, levelOf, experience, upgradeJob, aiSignature } from '../src/logic.js';
import { FAMILIES } from '../src/professions.js';
import { clientView } from '../src/pack.js';
import { LAYOUTS } from './layouts.mjs';
const T = new Date(2026, 11, 24);

const TITLES = {
  accounting: ['Senior Accountant', 'Finance Manager', 'Chief Financial Officer', 'Internal Auditor', 'Accounts Payable Specialist', 'Financial Controller', 'Tax Consultant', 'Accounts Executive', 'Cost Controller'],
  hr: ['HR Manager', 'Talent Acquisition Lead', 'HRBP', 'Payroll Specialist', 'Recruitment Consultant', 'Head of Human Resources'],
  hse: ['QHSE Manager', 'Safety Officer', 'HSE Director', 'EHS Engineer'], admin: ['Office Manager', 'Executive Assistant', 'Receptionist'], documents: ['Document Controller'],
  sales: ['Sales Manager', 'Key Account Manager', 'Account Executive', 'Business Development Director', 'Telesales Agent', 'Sales Engineer'], realestate: ['Real Estate Agent', 'Property Consultant', 'Leasing Manager'],
  marketing: ['Digital Marketing Manager', 'Social Media Executive', 'Brand Manager', 'Content Writer'], civil: ['Civil Engineer', 'Site Engineer', 'Construction Manager'], qs: ['Senior Quantity Surveyor', 'Estimation Engineer'],
  architect: ['Senior Architect', 'AutoCAD Draughtsman', 'BIM Coordinator'], project: ['Project Manager', 'PMO Lead', 'Project Coordinator'], operations: ['Operations Manager', 'General Manager', 'Chief Operating Officer', 'Branch Manager'],
  electrical: ['Electrical Engineer', 'Electrician'], mechanical: ['Mechanical Engineer', 'HVAC Technician', 'MEP Manager', 'Maintenance Supervisor'], plumber: ['Plumber'], welder: ['6G Welder'], carpenter: ['Carpenter'], facilities: ['Facilities Manager'],
  software: ['Software Engineer', 'Full Stack Developer', 'DevOps Engineer', 'Frontend Developer'], itsupport: ['IT Support Engineer', 'Network Administrator', 'Cybersecurity Analyst', 'IT Manager'], data: ['Data Analyst', 'Business Analyst', 'Data Scientist'], product: ['Product Manager'],
  driver: ['Heavy Truck Driver', 'Light Driver'], logistics: ['Logistics Manager', 'Warehouse Supervisor', 'Storekeeper', 'Supply Chain Director', 'Freight Forwarding Executive'], purchase: ['Procurement Manager', 'Purchase Officer', 'Buyer'],
  service: ['Customer Service Representative', 'Call Center Agent', 'Cashier'], retail: ['Store Manager', 'Visual Merchandiser'], chef: ['Executive Chef', 'Commis II'], waiter: ['Waitress', 'Barista'], housekeeping: ['Housekeeping Supervisor', 'Room Attendant'],
  teaching: ['Mathematics Teacher', 'Lecturer'], doctor: ['General Practitioner', 'Dentist'], nurse: ['Registered Nurse'], pharmacy: ['Pharmacist', 'Lab Technician'], legal: ['Legal Advisor', 'PRO', 'Compliance Manager'], design: ['Graphic Designer', 'Interior Designer', 'Video Editor'],
  security: ['Security Guard'], quality: ['QA/QC Engineer', 'Quality Manager'], production: ['Production Manager', 'Machine Operator'], oilgas: ['Piping Engineer', 'Drilling Supervisor'], banking: ['Credit Analyst', 'Insurance Advisor'], travel: ['Travel Consultant', 'Cabin Crew'], events: ['Event Manager', 'Journalist'], beauty: ['Hair Stylist', 'Personal Trainer'],
};
for (const [family, titles] of Object.entries(TITLES)) test(`profession: ${FAMILIES[family].name}`, () => { assert.deepEqual(titles.filter((t) => familyOf(t) !== family).map((t) => `${t} -> ${familyOf(t)}`), []); });
test('every profession is covered by a title test, and its own suggestions are understood', () => {
  assert.deepEqual(Object.keys(FAMILIES).filter((k) => !TITLES[k] && k !== 'mason'), []);
  for (const f of Object.values(FAMILIES)) for (const x of [...f.tasks, ...f.skills, ...f.software, ...f.certs]) assert.equal(findItem(x, [`Responsible for ${x} every week`]).status, 'met', x);
});
test('job levels', () => { for (const [t, n] of [['Accounts Trainee', 1], ['Assistant Accountant', 1], ['Accountant', 2], ['Sales Executive', 2], ['Executive Assistant', 2], ['Senior Accountant', 3], ['Assistant Manager', 3], ['Warehouse Supervisor', 3], ['Finance Manager', 4], ['Chief Accountant', 4], ['Head of HR', 5], ['CFO', 5], ['General Manager', 5], ['Assistant General Manager', 3]]) assert.equal(levelOf(t), n, t); });

test('the way people type a requirement', () => {
  const met = (want, line) => assert.equal(findItem(want, [line]).status, 'met', `${want} / ${line}`), not = (want, line) => assert.notEqual(findItem(want, [line]).status, 'met', `${want} / ${line}`);
  met('VAT related', 'Prepared VAT returns for the FTA'); met('should work in logistic companies', 'Accountant - Blue Sea Freight Forwarding LLC'); met('Management where improved business', 'Increased revenue by 30% in two years; managed a team of 12') ; met('day to day leads generator', 'Generated leads through cold calling');
  met('Leadership', 'Led a team of 8 technicians'); met('CRM', 'Used HubSpot daily'); met('Trading company', 'Al Safa General Trading LLC'); met('construction company', 'Delta Building Contracting');
  not('Logistics', 'Prepared VAT returns'); not('HubSpot', 'Good knowledge of CRM'); not('SAP FICO', 'Used SAP MM'); not('CMA', 'ACCA member'); not('Oil and gas', 'Worked in a bank');
  assert.equal(findItem('SAP', ['No knowledge of SAP']).status, 'not_met');
});

const cv = (jobs, more = '') => `Test Person\nAccountant\ntest.person@example.com 0501234567\nDubai, UAE\nWork Experience\n${jobs}\nEducation\nBachelor of Commerce\n${more}`;
const job = (o) => ({ ...blankJob(), title: 'Accountant', relevant: { imp: 'nice', min: '1', max: '' }, ...o });
const run = (text, j) => { const an = readText(text, j); return { an, e: evaluate(an, j, T) }; };
const four = { current: { imp: 'must', min: '4', max: '' } };
test('years in the current company', () => {
  let r = run(cv('Accountant, Blue Creek Trading LLC, Dubai\nJan 2020 - Present\nVAT returns and ledgers'), job(four)); assert.equal(r.e.group, 'matched'); assert.equal(r.e.exp.current.years, 7);
  r = run(cv('Accountant, Blue Creek Trading LLC, Dubai\nJan 2025 - Present\nVAT returns and ledgers\nAccountant, Red Hill Foods LLC, Dubai\nJan 2015 - Dec 2024\nVAT returns and ledgers'), job(four)); assert.equal(r.e.group, 'rejected'); assert.match(r.e.reason, /current company is 2 years, needed at least 4/i);
  // promoted inside the same company: both periods count
  r = run(cv('Senior Accountant, Blue Creek Trading LLC, Dubai\nJan 2025 - Present\nVAT returns and ledgers\nAccountant, Blue Creek Trading\nJan 2019 - Dec 2024\nVAT returns and ledgers'), job(four)); assert.equal(r.e.group, 'matched'); assert.equal(r.e.exp.current.years, 8);
  // the company was written once above two positions, so it is not certain: a warning, not a rejection
  r = run(cv('Blue Creek Trading LLC, Dubai\nSenior Accountant\nJan 2025 - Present\nPreparing monthly reports for the board\nAccountant\nJan 2019 - Dec 2024\nHandling ledgers and vouchers'), job(four)); assert.notEqual(r.e.group, 'rejected', r.e.reason);
  // not working now: a person decides
  r = run(cv('Accountant, Blue Creek Trading LLC, Dubai\nJan 2015 - Mar 2026\nVAT returns and ledgers'), job(four)); assert.equal(r.e.group, 'matched'); assert.match(r.e.warnings.join(), /No current job is shown. The last one was Blue Creek Trading LLC/);
  r = run(cv('Accountant, Blue Creek Trading LLC, Dubai\nJan 2025 - Present\nLedgers'), job({ current: { imp: 'nice', min: '4', max: '' } })); assert.equal(r.e.group, 'matched'); assert.ok(r.e.gaps.some((g) => /current company/.test(g)));
});
test('work background must be shown in the jobs', () => {
  const j = job({ work: { imp: 'must', items: ['Logistics company', 'VAT related'] } });
  let r = run(cv('Accountant, Swift Cargo LLC, Dubai\nJan 2020 - Present\nVAT returns and ledgers'), j); assert.deepEqual(r.an.requirements.map((x) => x.status), ['met', 'met']); assert.match(r.an.requirements[0].note, /Swift Cargo/);
  r = run(cv('Accountant, Green Foods LLC, Dubai\nJan 2020 - Present\nLedgers and vouchers', 'Skills\nLogistics, VAT'), j); assert.deepEqual(r.an.requirements.map((x) => x.status), ['partial', 'partial']); assert.equal(r.e.group, 'matched');
  r = run(cv('Accountant, Green Foods LLC, Dubai\nJan 2020 - Present\nLedgers and vouchers'), j); assert.deepEqual(r.an.requirements.map((x) => x.status), ['not_mentioned', 'not_mentioned']); assert.equal(r.e.group, 'matched', 'never rejected just because it is not mentioned');
});
test('a manager position warns about and ranks lower a junior person', () => {
  const j = job({ title: 'Finance Manager' }), a = run(cv('Finance Manager, Blue Creek Trading LLC, Dubai\nJan 2020 - Present\nBudgeting and VAT returns'), j).e, b = run(cv('Accountant, Blue Creek Trading LLC, Dubai\nJan 2020 - Present\nBudgeting and VAT returns'), j).e;
  assert.equal(b.group, 'matched'); assert.match(b.warnings.join(), /manager level; the highest related job found is regular level/); assert.ok(a.score > b.score); assert.ok(!a.warnings.join().includes('level'));
});
test('positions saved before this update still open and need no new reading', () => {
  const old = blankJob(); for (const k of ['current', 'work', 'skills']) delete old[k]; old.weights = { relevant: 40, duties: 25, software: 15, gcc: 10, education: 10, total: 10 }; old.title = 'Accountant';
  const j = upgradeJob(old); assert.equal(j.weights.relevant, 40); assert.equal(j.weights.work, 20); assert.deepEqual(j.skills.items, []); assert.ok(aiSignature(j)); assert.ok(experience({ jobs: [] }, T).current);
});
test('only the city and country of an address are shown to a client', () => { assert.equal(shortPlace('Villa 12, Street 4, Al Nahda, Dubai, UAE'), 'Dubai, United Arab Emirates'); assert.equal(shortPlace('Kochi, Kerala'), 'India'); });

test('mistakes found by looking at real output', () => {
  const text = (id) => LAYOUTS.find((l) => l.id === id).text, read = (id) => readText(text(id), job({}));
  const rosalie = read('dates-before-title'), e = evaluate(rosalie, job({}), T);
  assert.match(rosalie.jobs[1].company, /Blue Lagoon/); assert.equal(rosalie.jobs[1].country, 'Philippines'); assert.ok(e.exp.gcc.years < 7, 'a job in Manila is not GCC experience');
  const table = read('n-table'); assert.equal(table.visa, 'Own Visa'); assert.equal(table.location, 'Rolla, Sharjah, UAE'); assert.equal(table.name, 'Rafiqul Islam');
  const cm = read('n-finance-manager'); assert.equal(cm.location, 'Business Bay, Dubai'); assert.equal(cm.jobs[1].country, 'Portugal'); assert.equal(read('n-no-headings').location, 'Dubai UAE'); assert.equal(read('recruiter-for-accountant').location, 'Dubai');
  assert.equal(read('doc-controller').jobs[0].company, 'Summit Engineering Consultants, Dubai'); assert.equal(read('n-year-first').jobs[0].title, 'Document Controller');
  for (const l of LAYOUTS) { const a = readText(l.text, l.job); assert.ok(!/@|\d{7}|\|/.test(a.location), `${l.id}: ${a.location}`); }
  assert.equal(read('n-taxi').location, 'Works in United Arab Emirates');
  const an = read('title-dates-right'), row = { an, ev: evaluate(an, job({}), T), score: 8, rec: {} }, v = clientView(row, 0, job({}), { names: false });
  assert.match(v.education.join(), /B\.Com/); assert.ok(!/SKILLS/.test(v.skills.join()));
});
