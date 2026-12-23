// Fictional resumes written in many different styles. want: what a careful person would conclude.
import { JOB } from './fixtures.mjs';
import { blankJob } from '../src/logic.js';
const job = (title, similar, duties, more = {}) => ({ ...blankJob(), title, similar, duties: { imp: 'nice', items: duties }, relevant: { imp: 'must', min: '3', max: '' }, ...more });
export const HR = job('HR Recruiter', ['Talent Acquisition Specialist'], ['End to end recruitment', 'Payroll']);
export const HSE = job('HSE Manager', ['Safety Manager', 'HSE Engineer'], ['Risk assessment', 'Site inspections'], { certificates: { imp: 'must', items: ['NEBOSH'] } });
export const SALES = job('Sales Executive', ['Business Development Executive'], ['Lead generation', 'Client visits'], { other: { imp: 'must', items: ['UAE driving licence'] } });
export const DOCS = job('Document Controller', [], ['Document control'], { software: { imp: 'nice', items: ['Aconex'] } });
export const LAYOUTS = [
  { id: 'title-dates-right', job: JOB, want: { group: 'matched', name: 'Sanjay Kurup', rel: [8, 9.1], email: 'sanjay.k@example.com', nat: 'India', visa: 'met', location: 'met', education: 'met', soft1: 'met' }, text: `CURRICULUM VITAE
SANJAY KURUP
Accountant
Mobile: +971 55 123 4567 | sanjay.k@example.com
Deira, Dubai, UAE
CAREER OBJECTIVE
To obtain a challenging position in accounts and grow with the company.
PROFESSIONAL EXPERIENCE
Al Noor General Trading LLC, Dubai | Jan 2021 – Till Date
Accountant
• Handling day to day accounts in Tally Prime
• Preparing VAT returns and filing through FTA portal
• Bank reconciliation and payroll
Green Valley Exports, Kochi, India | March 2018 – Dec 2020
Junior Accountant
• Maintaining ledgers and vouchers
EDUCATION
B.Com (Finance & Taxation), Mahatma Gandhi University, 2015 - 2018
COMPUTER SKILLS
Tally Prime, MS Office, Peachtree
PERSONAL DETAILS
Nationality : Indian
Date of Birth : 12/05/1996
Visa Status : Husband Visa
Languages : English, Hindi, Malayalam
Permanent Address : Kollam, Kerala, India` },
  { id: 'company-first-colon', job: JOB, want: { group: 'matched', name: 'Mohammed Irfan Qureshi', rel: [10, 12.2], nat: 'Pakistan', visa: 'not_mentioned', education: 'met' }, text: `MOHAMMED IRFAN QURESHI
Email: irfan.q@example.com   Cell: 052-7654321
Address: Al Nahda 2, Sharjah
WORK HISTORY
Company Name: Falcon Building Materials LLC, Sharjah
Designation: Senior Accountant
Duration: 05/2019 to Present
Responsibilities:
Finalization of accounts up to trial balance.
Accounts payable and accounts receivable.
VAT filing.
Company Name: Crescent Sugar Mills, Faisalabad, Pakistan
Designation: Accounts Officer
Duration: 02/2015 to 04/2019
Responsibilities:
Cash book, petty cash and vouchers.
ACADEMIC QUALIFICATION
Bachelor of Commerce - University of the Punjab
Software: Tally ERP 9, QuickBooks, MS Excel
Nationality: Pakistani` },
  { id: 'dates-before-title', job: JOB, want: { group: 'matched', name: 'Rosalie Dimaano', rel: [5.5, 7.2], nat: 'Philippines', visa: 'met' }, text: `ROSALIE M. DIMAANO
Abu Dhabi, United Arab Emirates
rosalie.d@example.com
+971-50-222-3344
Summary
Accountant with 6 years of experience in the UAE.
Experience
2020 - Present
Accounts Executive
Oasis Hospitality Group, Abu Dhabi
Prepares journal entries, supplier payments and VAT documentation using MS Excel and Tally.
2017 - 2019
Hotel Receptionist
Blue Lagoon Hotel, Manila
Front desk, reservations and guest check-in.
Education
Bachelor of Science in Accountancy, 2017
Personal Information
Nationality: Filipino
Visa: Spouse visa` },
  { id: 'recruiter-for-accountant', job: JOB, want: { group: 'other' }, text: `Neha Kapoor
HR Recruiter
neha.k@example.com | +971 56 111 2222 | Dubai
Work Experience
HR Recruiter, Peoplefirst Consultants, Dubai (June 2019 - Present)
- End to end recruitment for accountants, engineers and sales staff
- Screening CVs, interviews and onboarding
- Visa processing for new joiners
HR Assistant, Orbit Services, Delhi (Jan 2016 - May 2019)
- Staff files and leave management
Education
MBA in Human Resources, 2015
Skills: MS Office, LinkedIn Recruiter` },
  { id: 'same-recruiter-for-hr', job: HR, want: { group: 'matched', rel: [10, 11.1] }, text: null, same: 'recruiter-for-accountant' },
  { id: 'accountant-for-hr', job: HR, want: { group: 'other' }, text: null, same: 'title-dates-right' },
  { id: 'hse', job: HSE, want: { group: 'matched', name: 'Kwame Boateng', rel: [9, 11.5], cert1: 'met' }, text: `Kwame Boateng
QHSE Manager | NEBOSH IGC | IOSH
Musaffah, Abu Dhabi
kwame.b@example.com, 0561234567
EMPLOYMENT HISTORY
QHSE Manager
Pinnacle Contracting LLC, Abu Dhabi, UAE
September 2020 - Present
Leading a team of 12 safety officers. Conducting risk assessments, toolbox talks and site inspections.
HSE Engineer
Volta Oil Services, Accra, Ghana
Oct. 2015 - Aug. 2020
Incident investigation and safety training.
EDUCATION
BSc Environmental Science, University of Ghana, 2015
CERTIFICATIONS
NEBOSH International General Certificate
Lead Auditor ISO 45001` },
  { id: 'hse-for-accountant', job: JOB, want: { group: 'other' }, text: null, same: 'hse' },
  { id: 'sales-no-licence', job: SALES, want: { group: 'matched', rel: [7, 8.5], duty1: 'met', other1: 'not_mentioned' }, text: `HASSAN EL SAYED
Sales Executive
Address: International City, Dubai, UAE | 0509876543 | hassan.s@example.com
Experience
Sales Executive - Prime Furniture LLC, Dubai, UAE
Mar 2021 to Present
Generating leads through cold calling and client visits. Achieved 120% of target.
Showroom Salesman - City Electronics, Cairo, Egypt
2018 to 2020
Education
Bachelor of Business Administration, Cairo University, 2017` },
  { id: 'admin-for-sales', job: SALES, want: { group: 'other' }, text: `Sunita Thapa
Receptionist cum Admin Assistant
sunita.t@example.com  0581112233
Al Karama, Dubai
WORK EXPERIENCE
Receptionist cum Admin Assistant
Bright Smile Dental Center, Dubai
Aug 2022 - Present
Answering phone calls, scheduling meetings, office supplies.
Office Assistant
Himal Travels, Kathmandu, Nepal
2019 - 2022
EDUCATION
Higher Secondary, Kathmandu` },
  { id: 'doc-controller', job: DOCS, want: { group: 'matched', rel: [6, 8.5], soft1: 'met' }, text: `Name: Binu Thomas
Position Applied: Document Controller
Email: binu.t@example.com Mob: +971 54 333 4444
Professional Experience
1) Document Controller at Summit Engineering Consultants, Dubai from 10-06-2019 to till date
Aconex, transmittals, submittals and drawing register.
2) Data Entry Clerk at Kerala Water Works, Kochi from 01-02-2016 to 30-04-2019
Education
Diploma in Computer Applications` },
  { id: 'fresher', job: JOB, want: { group: 'rejected' }, text: `Aleena Babu
aleena.b@example.com | +971 58 000 1111 | Ajman, UAE
Objective
Fresh commerce graduate looking for an accountant position.
Education
Bachelor of Commerce, 2026, Kerala University
Skills
Tally ERP 9, MS Excel
Fresher, no work experience.` },
  { id: 'short-experience', job: JOB, want: { group: 'rejected' }, text: `George Philip
Accountant
george.p@example.com 0502223333
Bur Dubai, Dubai, UAE
Experience
Accountant, Silver Line Cargo, Dubai
Feb 2025 - Present
Daily accounts, invoicing and VAT return filing.
Accounts Trainee, Mathew & Co Chartered Accountants, Kochi
Jun 2024 - Dec 2024
Education
B.Com 2024
Visa Status: Father's visa
Skills: Tally, Excel` },
  { id: 'overseas', job: JOB, want: { group: 'rejected' }, text: `Ramesh Gupta
Senior Accountant
Address: Andheri East, Mumbai, India
ramesh.g@example.com +91 98200 12345
Experience
Senior Accountant, Mahalaxmi Industries, Mumbai
April 2014 - Present
Ledgers, GST returns, balance sheet and finalization.
Education
M.Com, Mumbai University
Skills: Tally ERP 9, Advanced Excel` },
  { id: 'employment-visa', job: JOB, want: { group: 'rejected' }, text: `Khalid Mansoor
Accountant
khalid.m@example.com 0551231234
Location: Dubai
Visa Status: Employment Visa
Experience
Accountant, Horizon Gifts Trading, Dubai, UAE, 2017 - Present
Bank reconciliation, VAT filing, payroll in Tally and Excel.
Education
Bachelor's Degree in Accounting` },
  { id: 'mentions-accounts', job: JOB, want: { group: 'other' }, text: `Peter Mwangi
Key Account Manager - Sales
peter.m@example.com 0567778888
Dubai, UAE
Experience
Key Account Manager, Fresh Foods Distribution, Dubai, UAE
Jan 2018 - Present
Managing key accounts, sales targets and client visits.
Sales Representative, Nairobi Beverages, Kenya
2014 - 2017
Education
Diploma in Sales and Marketing` },
  { id: 'office-with-books', job: JOB, want: { group: 'review' }, text: `Shirin Akhtar
Office Coordinator
shirin.a@example.com 0523334444
Sharjah, UAE
Work Experience
Office Coordinator, Star Aluminium, Sharjah
July 2018 - Present
Prepared vouchers, maintained ledgers, invoicing and petty cash. VAT files for the auditor.
Education
Bachelor of Arts` },
  { id: 'undated', job: JOB, want: { group: ['matched', 'review'] }, text: `Thomas Varghese
Accountant
thomas.v@example.com 0504445555
Dubai, UAE
8+ years of experience as an accountant in the GCC
Work Experience
Accountant - Eastern Traders, Dubai
Accountant - Gulf Pearl, Muscat, Oman
Education
Bachelor of Commerce
Tally, Excel. Visa: Own visa` },
  { id: 'apostrophe-years', job: JOB, want: { group: 'matched', rel: [6.5, 9.2] }, text: `LINA HADDAD
Chief Accountant
lina.h@example.com 0506667777
Dubai Marina, Dubai
EMPLOYMENT
Chief Accountant – Cedar Real Estate, Dubai (Sep'19 – Present)
Financial statements, audits, VAT.
Accountant – Beirut Press, Lebanon (Nov'17 – Aug'19)
EDUCATION
Bachelor degree in Business Administration
Excel, Tally, Oracle` },
  { id: 'career-change', job: JOB, want: { group: 'matched', partial: true }, text: `Maya Fernando
maya.f@example.com 0508889999
Al Barsha, Dubai, UAE
Experience
Store Manager, Trendy Kids Fashion, Dubai
Jan 2025 - Present
Managing the shop team and stock counts.
Accountant, Trendy Kids Fashion, Dubai
Feb 2017 - Dec 2024
Accounts payable, VAT returns, Tally and Excel.
Education
Bachelor of Commerce, Colombo` },
  { id: 'arabic', job: JOB, want: { group: 'review' }, text: `سارة محمد أحمد
محاسبة
دبي، الإمارات العربية المتحدة
الخبرة العملية
محاسبة في شركة النور للتجارة من ٢٠١٨ حتى الآن
إعداد القيود اليومية والتسويات البنكية وإقرارات ضريبة القيمة المضافة
التعليم
بكالوريوس محاسبة جامعة القاهرة
sara@example.com 0501112222` },
  { id: 'referees-emails', job: JOB, want: { group: 'matched', email: 'joan.a@example.com' }, text: `Joan Achieng
Accountant
joan.a@example.com 0502020202
Dubai, UAE
Experience
Accountant, Lakeview Clinic, Dubai, May 2019 - Present
General ledger and VAT documentation in Tally. Reports in Excel.
Education
Bachelor of Commerce, University of Nairobi
References
Mr. John Smith, Finance Manager, john.s@example.com, 0503030303
Ms. Ann Lee, HR Manager, ann.l@example.com` },
];
for (const l of LAYOUTS) if (l.same) l.text = LAYOUTS.find((x) => x.id === l.same).text;
// A second set, written after the rules, to see how they cope with resumes they were not adjusted for.
LAYOUTS.push(
  { id: 'n-taxi', job: JOB, want: { group: 'other' }, text: `Abdul Rahim\nLight Driver\nPhone 0501231231\nExperience\nTaxi Driver, City Cabs, Dubai, UAE\n2016 - Present\nDriving passengers across Dubai.\nEducation\nSecondary School` },
  { id: 'n-finance-manager', job: JOB, want: { group: 'matched', rel: [13, 15.2] }, text: `CARLOS MENDES\nFinance Manager, ACCA\ncarlos.m@example.com • +971 50 909 0909 • Business Bay, Dubai\n\nPROFILE\nFinance professional with over 14 years’ experience across the UAE and Portugal.\n\nCAREER HISTORY\nFinance Manager                                  Aug 2018 – Present\nMeridian Yachts FZE, Dubai, UAE\n• Lead month-end close, budgeting and VAT compliance.\n• Supervise three accountants.\nAssistant Accountant                             Jan 2012 – Jul 2018\nPorto Cork SA, Portugal\n• Prepared ledgers and supplier payments.\n\nQUALIFICATIONS\nACCA Member, 2016\nBSc Economics, University of Porto, 2011\n\nIT\nSAP, Excel, Tally` },
  { id: 'n-table', job: JOB, want: { group: 'matched', rel: [12, 12.8], nat: 'Bangladesh', visa: 'met' }, text: `BIO DATA\nName | Rafiqul Islam\nNationality | Bangladeshi\nVisa Status | Own Visa\nContact No | 0544443333\nEmail | rafiq@example.com\nPresent Address | Rolla, Sharjah, UAE\nWORK EXPERIENCE\nCompany | Position | Period\nAl Hilal Steel LLC, Sharjah | Accountant | 01/2019 - Till date\nDhaka Knitwear Ltd, Dhaka | Asst. Accountant | 06/2014 - 11/2018\nEDUCATIONAL QUALIFICATION\nB.Com | National University | 2013\nCOMPUTER SKILL\nMS Excel, Tally` },
  { id: 'n-hr-admin-mixed', job: HR, want: { group: ['matched', 'review'] }, text: `Reem Khoury\nHR & Admin Officer\nreem@example.com 0567890123\nDubai, UAE\nEXPERIENCE\nHR & Admin Officer | Nova Interiors | Dubai, UAE | 2019-03 - Present\nRecruitment, payroll through WPS, leave management and office administration.\nEDUCATION\nBachelor of Arts, Lebanese University` },
  { id: 'n-no-headings', job: SALES, want: { group: 'matched', other1: 'met' }, text: `Faisal Noor, Dubai UAE, 0509998888, faisal.n@example.com\nSales Executive at Omega Water Filters, Dubai since March 2020 (present)\nCold calling, lead generation and client visits all over Dubai\nSales Promoter at Metro Mall, Lahore, Pakistan, 2016 to 2019\nBachelor of Arts from Punjab University\nValid UAE Driving License` },
  { id: 'n-visit-visa', job: JOB, want: { group: 'rejected' }, text: `Deepa Raman\nAccountant\ndeepa.r@example.com 0521112233\nCurrent Location: Dubai\nVisa: Visit visa (valid until Feb 2027)\nExperience\nSenior Accountant, Lotus Pharma, Chennai, India. June 2016 to October 2026\nAccounts payable, receivable, tax filing. Tally, Excel.\nEducation\nB.Com, University of Madras` },
  { id: 'n-hidden-skill', job: JOB, want: { group: ['matched', 'review'] }, text: `Arjun Das\narjun.d@example.com 0503334444\nDubai\nExperience\nBack Office Executive - Royal Stationery, Dubai, UAE (Jan 2019 - Present)\nBookkeeping in Tally, bank reconciliation, VAT return filing and invoicing.\nEducation\nB.Com` },
  { id: 'n-auditor', job: JOB, want: { group: 'matched' }, text: `FATHIMA RIZWAN\nAudit Assistant\nfathima@example.com +94 77 123 4567 / +971 56 565 6565\nSharjah, UAE\nPROFESSIONAL EXPERIENCE\nAudit Assistant, KLM Auditors, Sharjah, UAE 10/2021 – Present\nVAT returns, audits of trading companies.\nAccounts Executive, Colombo Tea, Sri Lanka 01/2018 – 08/2021\nEDUCATION\nBBA Accounting\nSKILLS\nTally, MS Office` },
  { id: 'n-engineer', job: HSE, want: { group: 'other' }, text: `Wael Abbas\nCivil Site Engineer\nwael@example.com 0501010101\nAbu Dhabi\nWORK EXPERIENCE\nSite Engineer, Delta Bridges, Abu Dhabi, UAE, May 2017 - Present\nConcrete works, shop drawings, coordination with the safety department.\nEDUCATION\nBSc Civil Engineering, Cairo University` },
  { id: 'n-year-first', job: DOCS, want: { group: 'matched', rel: [5.5, 8.2] }, text: `Curriculum Vitae\nJinu Abraham\njinu@example.com, 0588887777, Dubai\nWork Experience:\n2019 - Current: Document Controller, Atlas MEP, Dubai\nIncoming and outgoing transmittals using Aconex.\n2015 - 2018: Secretary, Holy Cross School, Kottayam, India\nEducation: Bachelor of Arts` },
);
