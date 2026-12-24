// Fictional senior resumes from many professions. Each is screened for its own position and for all the others.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readText } from '../src/rules.js';
import { evaluate, blankJob } from '../src/logic.js';
const cv = (name, title, jobs, edu, more = '') => `${name}\n${title}\n${name.toLowerCase().replace(/ /g, '.')}@example.com | +971 50 ${100 + name.length} 7788 | Dubai, UAE\nPROFESSIONAL EXPERIENCE\n${jobs}\nEDUCATION\n${edu}\n${more}`;
const PEOPLE = [
  ['Finance Manager', cv('Omer Siddiqui', 'Finance Manager', 'Finance Manager | Bright Steel Trading LLC, Dubai | Mar 2018 - Present\nLed a team of 6 accountants, monthly closing, budgeting and VAT returns.\nImplemented SAP and coordinated with sales and procurement departments.\nSenior Accountant | Orchid Foods, Karachi, Pakistan | Jan 2011 - Feb 2018\nLedgers, audit support and payroll', 'ACCA, 2012')],
  ['HR Manager', cv('Priya Menon', 'HR Manager', 'HR Manager\nSkyline Hotels Group, Dubai, UAE\n06/2017 - Present\nManpower planning, employee relations, performance appraisals and UAE labour law.\nManaging recruitment for accountants, chefs and drivers.\nHR Executive\nNova Retail, Bangalore, India\n04/2012 - 05/2017\nOnboarding and payroll', 'MBA Human Resources')],
  ['HSE Manager', cv('Tomas Novak', 'HSE Manager - NEBOSH Diploma', 'HSE Manager, Gulf Marine Contracting, Abu Dhabi, UAE, Feb 2016 to date\nRisk assessments, incident investigation, permit to work and emergency drills for 900 workers.\nHSE Engineer, Vltava Construction, Czech Republic, 2008 to 2015\nSite inspections and toolbox talks', 'BSc Fire Safety Engineering', 'CERTIFICATIONS\nNEBOSH Diploma\nISO 45001 Lead Auditor')],
  ['Sales Manager', cv('Karim Fathy', 'Sales Manager', 'Sales Manager - Delta Building Materials LLC, Dubai (Jan 2019 - Present)\nGrew revenue by 40%, managed 8 sales executives, key accounts and quotations.\nSales Engineer - Nile Pumps, Cairo, Egypt (2012 - 2018)\nClient visits and tenders for construction projects', 'Bachelor of Mechanical Engineering')],
  ['Civil Engineer', cv('Ravi Shetty', 'Senior Civil Engineer', 'Senior Site Engineer\nAl Raha Contracting LLC, Abu Dhabi, UAE\nAug 2015 - Present\nConcrete works, rebar inspection, shop drawings and subcontractor coordination.\nSite Engineer\nKonkan Builders, Mumbai, India\nJun 2009 - Jul 2015\nVilla projects', 'B.Tech Civil Engineering', 'SOFTWARE\nAutoCAD, Primavera P6')],
  ['Logistics Manager', cv('Dinesh Kumara', 'Logistics Manager', 'Logistics Manager, Blue Ocean Freight LLC, Jebel Ali, Dubai | 2017 - Present\nCustoms clearance, freight forwarding, fleet of 40 trucks and warehouse team of 25.\nWarehouse Supervisor, Lanka Tea Exports, Colombo | 2010 - 2016\nStock counts and dispatch', 'Diploma in Supply Chain Management')],
  ['Software Engineer', cv('Yara Nassar', 'Senior Software Engineer', 'Senior Software Engineer | Payline Fintech, Dubai | Apr 2020 - Present\nBuilt payment APIs with Node.js, React and PostgreSQL. Docker and AWS.\nWeb Developer | Cedar Digital, Beirut, Lebanon | 2015 - 2020\nE-commerce websites', 'BSc Computer Science')],
  ['IT Manager', cv('Samuel Otieno', 'IT Manager', 'IT Manager\nPearl Hospitality, Dubai\n01/2018 - Present\nNetwork, firewalls, Office 365, servers and vendor contracts for 4 hotels.\nSystem Administrator\nSavanna Bank, Nairobi, Kenya\n02/2011 - 12/2017\nActive Directory and backups', 'BSc Information Technology', 'CERTIFICATIONS\nCCNA, ITIL')],
  ['Procurement Manager', cv('Lina Farouk', 'Procurement Manager', 'Procurement Manager - Emirates Fit Out LLC, Dubai (May 2016 - Present)\nSupplier negotiation, purchase orders, cost savings of 12% and vendor evaluation.\nPurchase Officer - Amman Steel, Jordan (2010 - 2016)\nRFQs and comparison sheets', 'Bachelor of Business Administration', 'CIPS Level 4')],
  ['Executive Chef', cv('Marco Bianchi', 'Executive Chef', 'Executive Chef, Azure Beach Resort, Dubai, 2016 - Present\nMenu planning, food costing, HACCP and a kitchen team of 35.\nSous Chef, Trattoria Verde, Rome, Italy, 2009 - 2016\nPasta section and staff training', 'Diploma in Culinary Arts')],
  ['Registered Nurse', cv('Grace Villanueva', 'Registered Nurse - DHA Licensed', 'Senior Staff Nurse\nCity Care Hospital, Dubai\nSept 2017 - Present\nICU patient care, medication and triage. Trained new nurses.\nStaff Nurse\nManila Medical Center, Philippines\n2010 - 2017\nWard duties and vital signs', 'BSc Nursing')],
  ['Marketing Manager', cv('Hannah Cole', 'Marketing Manager', 'Marketing Manager | Luma Cosmetics, Dubai | Oct 2019 - Present\nSocial media, Google Ads campaigns, events and influencer budget of AED 2,000,000.\nDigital Marketing Executive | Brightside Agency, London | 2014 - 2019\nSEO and email marketing for retail clients', 'BA Media and Communication')],
  ['Project Manager', cv('Anton Petrov', 'Project Manager, PMP', 'Senior Project Manager, Horizon Interiors, Dubai, UAE, July 2018 - Present\nProject planning, stakeholder meetings, budgets and risk registers for hotel fit-out.\nProject Coordinator, Neva Group, Moscow, Russia, 2011 - 2018\nProgress reports', "Master's degree in Management", 'CERTIFICATIONS\nPMP')],
  ['Mechanical Engineer', cv('Junaid Alam', 'Senior Mechanical Engineer', 'Senior Mechanical Engineer - Falcon MEP Contracting, Sharjah, UAE (Nov 2016 - Present)\nHVAC design, chillers, testing and commissioning.\nMaintenance Engineer - Indus Textile Mills, Lahore, Pakistan (2009 - 2016)\nPreventive maintenance of machines', 'BE Mechanical')],
  ['Quality Manager', cv('Elif Demir', 'QA/QC Manager', 'QA/QC Manager\nGolden Falcon Precast LLC, Dubai\nJan 2017 - Present\nISO 9001 audits, NCRs, inspection and test plans.\nQuality Inspector\nBosphorus Cement, Istanbul, Turkey\n2010 - 2016\nConcrete tests and reports', 'BSc Materials Engineering')],
  ['Legal Advisor', cv('Nadia Haddadi', 'Legal Counsel', 'Legal Counsel | Crescent Holding, Dubai | Feb 2017 - Present\nContract drafting, litigation management and regulatory compliance.\nLawyer | Atlas Law Office, Casablanca, Morocco | 2010 - 2017\nCommercial court cases', 'Bachelor of Law')],
];
const T = new Date(2026, 11, 24), group = (text, title) => {
  const job = { ...blankJob(), title, relevant: { imp: 'must', min: '5', max: '' }, current: { imp: 'must', min: '4', max: '' } };
  const [a, b] = [false, true].map((second) => evaluate(readText(text, job, { second }), job, T));
  return ['rejected', 'other'].includes(a.group) && a.group !== b.group ? 'review' : a.group;
};
test('every senior person is matched for their own position', () => { assert.deepEqual(PEOPLE.filter(([t, x]) => group(x, t) !== 'matched').map(([t, x]) => `${t}: ${group(x, t)}`), []); });
test('nobody is matched for a position of another profession', () => {
  const wrong = [], review = []; let n = 0;
  for (const [mine, text] of PEOPLE) for (const [title] of PEOPLE) if (title !== mine) { n++; const g = group(text, title); if (g === 'matched') wrong.push(`${mine} matched as ${title}`); if (g === 'review') review.push(`${mine} for ${title}`); }
  console.log(`${n} cross checks, ${review.length} sent to Needs Review: ${review.join('; ')}`);
  assert.deepEqual(wrong, []); assert.ok(review.length < n * 0.1);
});
test('years in the present company are read for everyone', () => { for (const [t, x] of PEOPLE) { const e = evaluate(readText(x, { ...blankJob(), title: t }), { ...blankJob(), title: t }, T); assert.ok(e.exp.current.known && e.exp.current.years >= 6 && e.exp.current.years < 12, `${t} ${e.exp.current.years}`); assert.ok(e.exp.gcc.years < e.exp.total.years, `${t}: home country job is not GCC`); } });

test('every way of writing a job that has not ended', () => {
  const job = { ...blankJob(), title: 'HSE Manager' };
  for (const d of ['Feb 2016 to date', 'Feb 2016 - till date', 'Feb 2016 - Present', '02/2016 to till now', 'Feb 2016 - Current', 'Feb 2016 - ongoing', 'since Feb 2016', 'Feb 2016 up to date', 'Feb 2016 onwards', 'Feb 2016 - to date']) {
    const e = evaluate(readText(`Tomas Novak\nHSE Manager\nPROFESSIONAL EXPERIENCE\nHSE Manager, Gulf Marine Contracting, Abu Dhabi, UAE, ${d}\nRisk assessments and incident investigation.\nHSE Engineer, Vltava Construction, Czech Republic, 2008 to 2015\nSite inspections\nEDUCATION\nBSc Fire Safety`, job), job, T);
    assert.equal(e.exp.current.years, 10.9, d);
  }
});
