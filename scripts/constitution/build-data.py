# Run from the repo root: python3 scripts/constitution/build-data.py
import json
# ---- history as commits. branch: main = constitutional rule; ml-* = martial law / abeyance
C = []
def c(id, date, title, branch, kind, summary, diff=(), facts=(), who='', tag=''):
    C.append(dict(id=id, date=date, y=int(date[:4]), title=title, branch=branch, kind=kind, summary=summary,
                  diff=[list(d) for d in diff], facts=list(facts), who=who, tag=tag))
c('goi1935','1935-08-02','Government of India Act 1935','main','root',
  'The British Parliament\'s act for governing India. After 1947 Pakistan used it, adapted, as its first working constitution.',
  [('+','Federal system with provincial autonomy'),('+','Federal, Provincial and Concurrent legislative lists'),('+','Federal Court of India')],
  ['It was the longest act the British Parliament had passed until then.','Pakistan ran under it, as amended, until 1956.','Its three legislative lists are the ancestors of today\'s Federal Legislative List.'])
c('iia1947','1947-07-18','Indian Independence Act 1947','main','enact',
  'Created the two dominions of Pakistan and India from 14–15 August 1947, each with a Constituent Assembly free to make its own constitution.',
  [('+','Dominion of Pakistan, from 14 August 1947'),('+','Constituent Assembly with full law-making power'),('+','Governor-General as head of state'),('-','British Parliament\'s power over the new states')],
  ['It received royal assent on 18 July 1947.','Quaid-e-Azam Muhammad Ali Jinnah became the first Governor-General.','The first Constituent Assembly met on 10 August 1947 and elected Jinnah its President on 11 August.'],
  'British Parliament','v1947')
c('objres1949','1949-03-12','Objectives Resolution','main','enact',
  'The first Constituent Assembly adopted the principles the constitution would follow: sovereignty belongs to Allah, exercised by the people through their representatives within His limits.',
  [('+','Sovereignty belongs to Allah alone'),('+','Democracy, freedom, equality, tolerance and social justice as taught by Islam'),('+','Federation, with autonomous units'),('+','Safeguards for minorities and an independent judiciary')],
  ['It was moved by Prime Minister Liaquat Ali Khan on 7 March 1949.','It became the preamble of the 1956, 1962 and 1973 constitutions.','Article 2A (1985) made it a substantive part of the Constitution.'],
  'Liaquat Ali Khan')
c('bogra1953','1953-10-07','Muhammad Ali Bogra Formula','main','event',
  'A proposed compromise between East and West Pakistan: a bicameral legislature in which the two wings balanced each other.',
  [('+','Lower house by population (East Pakistan majority)'),('+','Upper house with equal seats for the five units'),('+','Joint session with parity between the two wings')],
  ['It was presented by Prime Minister Muhammad Ali Bogra.','It was never put into effect: the Assembly was dissolved in 1954.','Parity between the two wings later shaped the 1956 Constitution.'],
  'Muhammad Ali Bogra')
c('dissolve1954','1954-10-24','First Constituent Assembly dissolved','main','event',
  'Governor-General Ghulam Muhammad dissolved the Constituent Assembly just as it was finishing a draft constitution.',
  [('-','First Constituent Assembly'),('-','Draft constitution of 1954')],
  ['Its President, Maulvi Tamizuddin Khan, challenged the dissolution in court.','The Federal Court under Chief Justice Muhammad Munir upheld the dissolution (1955).','A second Constituent Assembly was elected indirectly in 1955.'],
  'Ghulam Muhammad')
c('oneunit1955','1955-10-14','One Unit','main','event',
  'The provinces and states of the western wing were merged into a single province, West Pakistan, to balance East Pakistan.',
  [('+','Province of West Pakistan (capital Lahore)'),('-','Punjab, Sindh, NWFP and Balochistan as separate provinces')],
  ['It was created by the Establishment of West Pakistan Act 1955.','It made parity possible: two units, East and West.','It was ended on 1 July 1970 under the Legal Framework Order of Yahya Khan.'])
c('c1956','1956-03-23','Constitution of 1956','main','enact',
  'Pakistan\'s first constitution. It made the country the Islamic Republic of Pakistan with a parliamentary system.',
  [('+','Islamic Republic of Pakistan'),('+','Parliamentary system; President must be a Muslim'),('+','Unicameral National Assembly with parity between East and West'),('+','Objectives Resolution as preamble'),('-','Dominion status and the Governor-General')],
  ['It was passed by the second Constituent Assembly on 29 February 1956.','Major General Iskander Mirza became the first President.','23 March is celebrated as Pakistan Day partly because the Constitution came into force that day.'],
  'Second Constituent Assembly','v1956')
c('ml1958','1958-10-07','First martial law','ml-1958','abrogate',
  'President Iskander Mirza abrogated the 1956 Constitution and declared martial law, with General Ayub Khan as Chief Martial Law Administrator. Ayub removed Mirza on 27 October.',
  [('-','Constitution of 1956'),('-','National and Provincial Assemblies'),('+','Martial law')],
  ['It was Pakistan\'s first martial law.','In the Dosso case (1958) the Supreme Court under Justice Munir accepted it, citing Kelsen\'s theory of revolutionary legality.','Ayub introduced Basic Democracies in 1959.'],
  'Iskander Mirza, Ayub Khan')
c('c1962','1962-03-01','Constitution of 1962','main','enact',
  'Ayub Khan\'s constitution: a presidential system, with the President and assemblies elected indirectly by 80,000 Basic Democrats.',
  [('+','Presidential system'),('+','Electoral college of Basic Democrats'),('+','Unicameral National Assembly'),('+','Advisory Council of Islamic Ideology'),('-','Parliamentary system'),('-','"Islamic" in the country\'s name (restored by the First Amendment, 1963)')],
  ['It was based on the report of the Shahabuddin Constitution Commission (1961).','It was announced on 1 March and came into force on 8 June 1962.','The Fundamental Rights were made justiciable by the First Amendment in 1963.'],
  'Ayub Khan','v1962')
c('ml1969','1969-03-25','Second martial law','ml-1969','abrogate',
  'After mass protests, Ayub Khan resigned and handed power to the army chief, General Yahya Khan, who abrogated the 1962 Constitution.',
  [('-','Constitution of 1962'),('+','Martial law')],
  ['Ayub handed over power instead of to the Speaker, as his own constitution required.','Yahya issued the Legal Framework Order in March 1970.','It led to the first general elections on the basis of adult franchise.'],
  'Yahya Khan')
c('lfo1970','1970-03-30','Legal Framework Order 1970','ml-1969','event',
  'Yahya Khan\'s order set the rules for the 1970 elections and for the assembly that would write a new constitution.',
  [('+','One person, one vote (adult franchise)'),('+','Seats by population: 313 in the National Assembly'),('-','One Unit (dissolved from 1 July 1970)'),('-','Parity between East and West')],
  ['The general elections were held in December 1970.','The Awami League won almost all of East Pakistan\'s seats; the PPP won most in the West.','The constitution had to be made within 120 days.'],
  'Yahya Khan')
c('interim1972','1972-04-21','Interim Constitution 1972','main','restore',
  'After the separation of East Pakistan, the National Assembly adopted an interim constitution and martial law ended.',
  [('+','Interim Constitution (presidential)'),('-','Martial law')],
  ['Zulfikar Ali Bhutto had become President and Chief Martial Law Administrator in December 1971.','In the Asma Jilani case (1972) the Supreme Court declared Yahya\'s martial law illegal and overruled the Dosso case.','It stayed in force until 14 August 1973.'],
  'Zulfikar Ali Bhutto')
c('c1973','1973-08-14','Constitution of 1973','main','enact',
  'The present Constitution. It was agreed by nearly all parties and brought in a federal parliamentary system with a two-house Parliament.',
  [('+','Federal parliamentary system; the Prime Minister leads the government'),('+','Bicameral Parliament: National Assembly and Senate'),('+','Islam the state religion (Article 2)'),('+','High treason for abrogating the Constitution (Article 6)'),('+','Council of Common Interests and National Finance Commission')],
  ['The National Assembly passed it on 10 April 1973; it came into force on 14 August 1973.','Zulfikar Ali Bhutto became Prime Minister and Fazal Elahi Chaudhry President.','It has 280 Articles in 12 Parts.'],
  'National Assembly','v1973')
c('a1-1974','1974-05-08','First Amendment','main','amend',
  'Changed Article 1 to drop the reference to East Pakistan after the recognition of Bangladesh.',
  [('-','East Pakistan in the territories of Pakistan'),('+','Territories of Pakistan as they stood after 1971')],
  ['Pakistan recognised Bangladesh in February 1974, during the Islamic Summit in Lahore.'])
c('a2-1974','1974-09-07','Second Amendment','main','amend',
  'Defined who is a Muslim for the purposes of the Constitution and law, and declared Ahmadis non-Muslims.',
  [('+','Definition of "Muslim" and "non-Muslim" (Article 260(3))')],
  ['It was passed unanimously by the National Assembly.','The definition is in Article 260, the definitions article.'])
c('ml1977','1977-07-05','Third martial law','ml-1977','abrogate',
  'General Zia-ul-Haq removed the Bhutto government. The Constitution was not abrogated but "held in abeyance".',
  [('~','Constitution held in abeyance'),('+','Martial law'),('-','National and Provincial Assemblies')],
  ['In the Nusrat Bhutto case (1977) the Supreme Court accepted it under the doctrine of necessity.','The Federal Shariat Court was set up in 1980.','The Provisional Constitution Order was issued in 1981.'],
  'Zia-ul-Haq')
c('rco1985','1985-03-02','Revival of the Constitution Order 1985','ml-1977','restore',
  'Zia revived the 1973 Constitution with major changes, after non-party elections in February 1985.',
  [('+','Article 2A: Objectives Resolution made a substantive part'),('+','Article 58(2)(b): President may dissolve the National Assembly'),('~','Balance of power moved from the Prime Minister to the President')],
  ['It was President\'s Order No. 14 of 1985.','Muhammad Khan Junejo became Prime Minister.','Most of its changes were approved by Parliament as the Eighth Amendment.'],
  'Zia-ul-Haq')
c('a8-1985','1985-11-11','Eighth Amendment','main','merge',
  'Parliament approved most of Zia\'s changes and validated his actions. Martial law was lifted on 30 December 1985.',
  [('+','Article 58(2)(b) confirmed'),('+','Article 270A: validation of martial-law laws and orders'),('-','Martial law (lifted 30 December 1985)')],
  ['58(2)(b) was later used to dismiss the governments of 1988, 1990, 1993 and 1996.','It made the system "semi-presidential".'],
  'Parliament')
c('a13-1997','1997-04-01','Thirteenth Amendment','main','amend',
  'Removed the President\'s power to dissolve the National Assembly on his own.',
  [('-','Article 58(2)(b)'),('-','Governors\' power to dissolve Provincial Assemblies on their own (Article 112(2)(b))')],
  ['It was passed in Nawaz Sharif\'s second government with a heavy majority.','The Fourteenth Amendment the same year added the anti-defection clause, Article 63A.'],
  'Nawaz Sharif')
c('a14-1997','1997-07-03','Fourteenth Amendment','main','amend',
  'Added Article 63A: a member who leaves or votes against their party can lose their seat.',
  [('+','Article 63A: disqualification on grounds of defection')],
  ['It aimed to stop "floor-crossing".','It was revised by later amendments, including the Eighteenth.'])
c('ml1999','1999-10-12','Fourth military takeover','ml-1999','abrogate',
  'General Pervez Musharraf removed the Nawaz Sharif government and held the Constitution in abeyance under a Provisional Constitution Order.',
  [('~','Constitution held in abeyance (PCO No. 1 of 1999)'),('+','Chief Executive'),('-','National and Provincial Assemblies suspended')],
  ['Martial law was not formally declared; Musharraf became "Chief Executive".','In the Zafar Ali Shah case (2000) the Supreme Court validated it and gave three years to hold elections.','Musharraf became President in June 2001.'],
  'Pervez Musharraf')
c('lfo2002','2002-08-21','Legal Framework Order 2002','ml-1999','restore',
  'Musharraf amended the Constitution by order before the October 2002 elections.',
  [('+','Article 58(2)(b) restored'),('+','National Security Council'),('+','More seats: 342 in the National Assembly, 100 in the Senate'),('+','Reserved seats for women')],
  ['Elections were held on 10 October 2002.','Most of it was approved by the Seventeenth Amendment.'],
  'Pervez Musharraf')
c('a17-2003','2003-12-31','Seventeenth Amendment','main','merge',
  'Parliament approved most of the Legal Framework Order, with 58(2)(b) subject to the Supreme Court.',
  [('+','58(2)(b), with a reference to the Supreme Court within 15 days'),('~','LFO validated'),('-','National Security Council from the Constitution (made by ordinary law)')],
  ['It was passed after an agreement with the MMA alliance.','Musharraf promised to give up the army post by the end of 2004, but did not until 2007.'],
  'Parliament')
c('em2007','2007-11-03','Emergency of 2007','ml-2007','abrogate',
  'Musharraf, as army chief, declared an emergency, held the Constitution in abeyance and removed senior judges.',
  [('~','Constitution held in abeyance (PCO 2007)'),('-','Chief Justice Iftikhar Muhammad Chaudhry and other judges removed')],
  ['The emergency was lifted on 15 December 2007.','The lawyers\' movement led to the restoration of the judges in March 2009.','The Supreme Court later ruled the emergency unconstitutional (2009).'],
  'Pervez Musharraf')
c('lift2007','2007-12-15','Emergency lifted','main','merge',
  'The emergency ended and the Constitution was restored before the February 2008 elections.',
  [('-','Emergency and PCO 2007')],
  ['Elections were held on 18 February 2008.','Musharraf resigned as President in August 2008.'])
c('a18-2010','2010-04-19','Eighteenth Amendment','main','amend',
  'The biggest change to the 1973 Constitution: it restored parliamentary democracy and gave the provinces much more power.',
  [('-','Article 58(2)(b): President\'s power to dissolve the National Assembly'),('-','Concurrent Legislative List'),('-','North-West Frontier Province (NWFP)'),('+','Khyber Pakhtunkhwa'),('+','Article 25A: free and compulsory education for children aged 5 to 16'),('+','Article 19A: right to information; Article 10A: right to a fair trial'),('+','Article 175A: Judicial Commission for appointing judges'),('+','Article 6: suspending or holding the Constitution in abeyance is also high treason')],
  ['It was passed unanimously and signed by President Asif Ali Zardari on 19 April 2010.','It was drafted by a committee chaired by Senator Raza Rabbani.','It made the Council of Common Interests meet at least every 90 days.'],
  'Parliament (Raza Rabbani committee)')
c('a19-2011','2011-01-01','Nineteenth Amendment','main','amend',
  'Changed the judicial appointment process after the Supreme Court\'s concerns about the Eighteenth Amendment.',
  [('~','Article 175A: more senior judges on the Judicial Commission'),('~','Parliamentary Committee\'s reasons for rejecting a nominee to be recorded')],
  ['It was passed in December 2010.'])
c('a20-2012','2012-02-28','Twentieth Amendment','main','amend',
  'Made the Election Commission more independent and set up neutral caretaker governments for elections.',
  [('+','Caretaker Prime Minister and Chief Ministers chosen by agreement of government and opposition'),('~','Election Commission members appointed by the same process as the Chief Election Commissioner')],
  ['Under it, an elected government handed power to another at the end of its full term for the first time, in 2013.'])
c('a21-2015','2015-01-07','Twenty-first Amendment','main','amend',
  'Allowed military courts to try terrorism cases for two years, after the Army Public School attack in Peshawar (16 December 2014).',
  [('+','Military courts for terrorism cases (two-year sunset clause)')],
  ['It was part of the National Action Plan.','The Twenty-third Amendment (2017) extended the courts for two more years.'])
c('a25-2018','2018-05-31','Twenty-fifth Amendment','main','amend',
  'Merged the Federally Administered Tribal Areas (FATA) into Khyber Pakhtunkhwa.',
  [('-','FATA as a separate territory'),('-','Article 247 (administration of tribal areas)'),('+','Tribal districts as part of Khyber Pakhtunkhwa')],
  ['It was signed by President Mamnoon Hussain on 31 May 2018.','The tribal districts elected members to the Khyber Pakhtunkhwa Assembly for the first time in 2019.'])
c('a26-2024','2024-10-21','Twenty-sixth Amendment','main','amend',
  'Changed how the Chief Justice of Pakistan is chosen and created constitutional benches.',
  [('+','Chief Justice chosen by a Special Parliamentary Committee from the three most senior judges, for three years'),('+','Constitutional benches in the Supreme Court and High Courts'),('+','Article 9A: right to a clean and healthy environment'),('+','Riba (interest) to be eliminated by 1 January 2028'),('~','Judicial Commission includes members of Parliament')],
  ['It was passed in October 2024 and signed on 21 October.','Justice Yahya Afridi became Chief Justice under the new process.'])
c('a27-2025','2025-11-13','Twenty-seventh Amendment','main','amend',
  'Created a Federal Constitutional Court and reorganised the command of the armed forces.',
  [('+','Federal Constitutional Court for constitutional cases'),('+','Chief of Defence Forces, held by the Chief of Army Staff'),('-','Chairman Joint Chiefs of Staff Committee (post to end)')],
  ['It was passed by both Houses in November 2025.','Recent: check the details against the official text.'],
  '', 'latest')
# ---- 1973 Constitution as a tree
T = []
def part(id, title, chapters): T.append(dict(id=id, title=title, chapters=chapters))
def ch(title, arts): return dict(title=title, arts=[dict(n=a[0], t=a[1], s=a[2]) for a in arts])
part('pre','Preamble',[ch('',[('Preamble','Preamble','Based on the Objectives Resolution: sovereignty belongs to Allah, and the State exercises power through the chosen representatives of the people.')])])
part('I','Part I · Introductory',[ch('',[
 ('1','The Republic and its territories','Pakistan is a Federal Republic called the Islamic Republic of Pakistan. Its territories are the provinces of Balochistan, Khyber Pakhtunkhwa, Punjab and Sindh, and the Islamabad Capital Territory.'),
 ('2','Islam to be State religion','Islam is the State religion of Pakistan.'),
 ('2A','Objectives Resolution','The principles of the Objectives Resolution are a substantive part of the Constitution. Added in 1985.'),
 ('3','Elimination of exploitation','The State shall end all forms of exploitation.'),
 ('4','Right to be dealt with in accordance with law','Everyone in Pakistan has the right to the protection of law. No one may be stopped from doing what the law does not forbid.'),
 ('5','Loyalty to State and obedience to Constitution','Loyalty to the State is the basic duty of every citizen, and obeying the Constitution and law is the duty of everyone.'),
 ('6','High treason','Abrogating, subverting, suspending or holding the Constitution in abeyance by force is high treason. No court can validate it (added in 2010).')])])
part('II','Part II · Fundamental Rights and Principles of Policy',[
 ch('Chapter 1 · Fundamental Rights',[
  ('8','Laws inconsistent with fundamental rights to be void','Any law that takes away or abridges a fundamental right is void to that extent.'),
  ('9','Security of person','No person shall be deprived of life or liberty except in accordance with law.'),
  ('9A','Clean and healthy environment','Every person has the right to a clean, healthy and sustainable environment. Added by the 26th Amendment (2024).'),
  ('10','Safeguards as to arrest and detention','A person arrested must be told why, may consult a lawyer, and must be brought before a magistrate within 24 hours.'),
  ('10A','Right to fair trial','Everyone is entitled to a fair trial and due process. Added in 2010.'),
  ('11','Slavery, forced labour etc. prohibited','Slavery is forbidden. Forced labour and the employment of children under 14 in factories, mines or hazardous work are prohibited.'),
  ('12','Protection against retrospective punishment','No one can be punished for an act that was not an offence when it was done.'),
  ('13','Protection against double punishment and self-incrimination','No one can be tried twice for the same offence, or forced to be a witness against themselves.'),
  ('14','Inviolability of dignity of man','The dignity of man and the privacy of home are inviolable. Torture to extract evidence is forbidden.'),
  ('15','Freedom of movement','Every citizen may stay in, enter and move freely throughout Pakistan.'),
  ('16','Freedom of assembly','Every citizen may assemble peacefully and without arms.'),
  ('17','Freedom of association','Every citizen may form associations or unions, and political parties.'),
  ('18','Freedom of trade, business or profession','Every citizen may take up any lawful profession or occupation.'),
  ('19','Freedom of speech','Every citizen has freedom of speech and expression, and there shall be freedom of the press, subject to reasonable restrictions.'),
  ('19A','Right to information','Every citizen has the right of access to information in all matters of public importance. Added in 2010.'),
  ('20','Freedom to profess religion','Every citizen may profess, practise and propagate their religion.'),
  ('22','Safeguards as to educational institutions','No one in a school or college must receive religious instruction of a religion other than their own.'),
  ('23','Provision as to property','Every citizen may acquire, hold and dispose of property anywhere in Pakistan.'),
  ('24','Protection of property rights','No one shall be deprived of property except in accordance with law and with compensation.'),
  ('25','Equality of citizens','All citizens are equal before law. There shall be no discrimination on the basis of sex.'),
  ('25A','Right to education','The State shall provide free and compulsory education to all children aged 5 to 16. Added in 2010.'),
  ('26','Non-discrimination in public places','No discrimination in access to public places on grounds of race, religion, caste, sex, residence or birth.'),
  ('27','Safeguard against discrimination in services','No citizen otherwise qualified shall be discriminated against in public service on grounds of race, religion, caste, sex, residence or birth.'),
  ('28','Preservation of language, script and culture','Any section of citizens with a distinct language, script or culture may preserve and promote it.')]),
 ch('Chapter 2 · Principles of Policy',[
  ('29','Principles of Policy','These principles guide the State, but they cannot be enforced in a court.'),
  ('31','Islamic way of life','The State shall help Muslims live their lives according to Islam, and make the teaching of the Holy Quran and Islamiat compulsory.'),
  ('32','Promotion of local Government institutions','The State shall encourage local government, with special representation for peasants, workers and women.'),
  ('34','Full participation of women in national life','Steps shall be taken to ensure the full participation of women in all spheres of national life.'),
  ('36','Protection of minorities','The State shall safeguard the rights and interests of minorities, including their representation in services.'),
  ('37','Promotion of social justice','Includes removing illiteracy, free secondary education, and speedy and cheap justice.'),
  ('38','Promotion of social and economic well-being','Includes eliminating riba (interest) as early as possible.'),
  ('40','Strengthening bonds with Muslim world','The State shall strengthen ties with Muslim countries and promote international peace.')])])
part('III','Part III · The Federation of Pakistan',[
 ch('Chapter 1 · The President',[
  ('41','The President','The President is the Head of State and represents the unity of the Republic. Must be a Muslim of at least 45 years, elected by an electoral college of both Houses and the four Provincial Assemblies.'),
  ('44','Term of office of President','Five years. A person may not hold the office for more than two terms in a row.'),
  ('45','President\'s power to grant pardon','The President may grant pardon or reduce any sentence passed by any court.'),
  ('47','Removal or impeachment of President','A two-thirds majority of the total members of Parliament in a joint sitting can remove or impeach the President.'),
  ('48','President to act on advice','The President acts on the advice of the Cabinet or the Prime Minister.')]),
 ch('Chapter 2 · The Parliament',[
  ('50','Majlis-e-Shoora (Parliament)','Parliament consists of the President and two Houses: the National Assembly and the Senate.'),
  ('51','National Assembly','Seats are allocated to the provinces and Islamabad by population, with seats reserved for women and non-Muslims. Members are elected for five years.'),
  ('59','The Senate','Each province has an equal number of seats in the Senate, with seats for technocrats, women and non-Muslims. Senators serve six years; half retire every three years.'),
  ('62','Qualifications for membership','Lists who may be elected to Parliament, including the requirement to be "sagacious, righteous, honest and ameen".'),
  ('63A','Disqualification on grounds of defection','A member who leaves their party, or votes against it on key votes, can lose their seat.'),
  ('70','Introduction and passing of Bills','A Bill on the Federal Legislative List may start in either House and must pass both.'),
  ('73','Money Bills','Money Bills start in the National Assembly only. The Senate can only make recommendations, within 14 days.'),
  ('89','Ordinances','When Parliament is not in session, the President may issue an Ordinance. It lapses after 120 days unless laid before and approved by Parliament.')]),
 ch('Chapter 3 · The Federal Government',[
  ('90','The Federal Government','Executive authority is exercised by the Federal Government: the Prime Minister and the Federal Ministers.'),
  ('91','The Cabinet','The Prime Minister is elected by a majority of the total members of the National Assembly.'),
  ('95','Vote of no-confidence against Prime Minister','At least 20% of the National Assembly can move it; it passes with a majority of the total members.'),
  ('100','Attorney-General for Pakistan','The President appoints the Attorney-General, the government\'s chief law officer.')])])
part('IV','Part IV · Provinces',[ch('',[
  ('101','Appointment of Governor','The President appoints a Governor for each province on the advice of the Prime Minister.'),
  ('106','Constitution of Provincial Assemblies','Each province has an assembly with general seats and seats reserved for women and non-Muslims.'),
  ('130','The Cabinet','The Chief Minister is elected by a majority of the total members of the Provincial Assembly.'),
  ('140A','Local Government','Each province must set up an elected local government system and devolve political, administrative and financial power to it.')])])
part('V','Part V · Relations between Federation and Provinces',[ch('',[
  ('142','Subject-matter of Federal and Provincial laws','Parliament makes laws on the Federal Legislative List; provinces make laws on everything not on it (residuary powers).'),
  ('144','Power of Parliament to legislate for provinces by consent','Parliament may legislate on a provincial matter if one or more Provincial Assemblies ask it to.'),
  ('153','Council of Common Interests','Chaired by the Prime Minister, with the four Chief Ministers and three federal members. Settles federal-provincial matters.'),
  ('155','Complaints as to interference with water supplies','Disputes between provinces over water go to the Council of Common Interests.'),
  ('156','National Economic Council','Chaired by the Prime Minister; reviews the economy and approves development plans.')])])
part('VI','Part VI · Finance, Property, Contracts and Suits',[ch('',[
  ('160','National Finance Commission','Recommends how federal tax revenue is shared between the Federation and the provinces. Set up at least every five years.'),
  ('161','Natural gas and hydro-electric power','The net proceeds of the federal duty on natural gas and of hydro-electric profits go to the province where they are produced.'),
  ('172','Ownerless property','Mineral oil and natural gas in a province are vested jointly and equally in that province and the Federation (since 2010).')])])
part('VII','Part VII · The Judicature',[ch('',[
  ('175','Establishment and jurisdiction of courts','There shall be a Supreme Court, a High Court for each province and Islamabad, and other courts made by law. The judiciary is separated from the executive.'),
  ('175A','Appointment of Judges','Judges of the Supreme Court and High Courts are appointed through the Judicial Commission of Pakistan.'),
  ('184','Original jurisdiction of Supreme Court','Includes disputes between governments and, under 184(3), questions of public importance about fundamental rights.'),
  ('186','Advisory jurisdiction','The President may ask the Supreme Court for its opinion on a question of law.'),
  ('189','Decisions of Supreme Court binding on other Courts','A decision of the Supreme Court on a question of law binds all other courts.'),
  ('199','Jurisdiction of High Court','High Courts can issue writs (such as habeas corpus) to enforce fundamental rights.'),
  ('203C','The Federal Shariat Court','Examines whether any law is against the injunctions of Islam (Chapter 3A, added in 1980).'),
  ('209','Supreme Judicial Council','Inquires into the conduct of judges and can recommend their removal.')])])
part('VIII','Part VIII · Elections',[ch('',[
  ('213','Chief Election Commissioner','Appointed by the President after consultation between the Prime Minister and the Leader of the Opposition.'),
  ('218','Election Commission','The Chief Election Commissioner and four members, one from each province. It must hold elections honestly, justly and fairly.'),
  ('224','Time of election and bye-election','General elections within 60 days of the end of the Assembly\'s term (90 days if dissolved early). A caretaker government runs the country meanwhile.')])])
part('IX','Part IX · Islamic Provisions',[ch('',[
  ('227','Provisions relating to the Holy Quran and Sunnah','All laws shall be brought in conformity with the Injunctions of Islam, and no law shall be made against them.'),
  ('228','Council of Islamic Ideology','Between 8 and 20 members, appointed by the President, including at least one woman.'),
  ('230','Functions of the Islamic Council','Advises Parliament and the Assemblies on whether laws are in line with Islam.')])])
part('X','Part X · Emergency Provisions',[ch('',[
  ('232','Proclamation of emergency on account of war or internal disturbance','The President may proclaim an emergency when Pakistan\'s security is threatened by war, external aggression or internal disturbance.'),
  ('233','Power to suspend fundamental rights','During an emergency, some fundamental rights can be suspended.'),
  ('234','Failure of constitutional machinery in a Province','The President may take over a province\'s government (Governor\'s rule) if it cannot run under the Constitution.'),
  ('235','Financial emergency','The President may proclaim a financial emergency if Pakistan\'s economic life or credit is threatened.')])])
part('XI','Part XI · Amendment of Constitution',[ch('',[
  ('238','Amendment of Constitution','The Constitution may be amended by an Act of Parliament.'),
  ('239','Constitution amendment Bill','Needs a two-thirds majority of the total members of each House. An amendment changing a province\'s limits also needs a two-thirds vote of that Provincial Assembly.')])])
part('XII','Part XII · Miscellaneous',[ch('',[
  ('242','Public Service Commission','Parliament and the provinces may set up Public Service Commissions (FPSC, PPSC and others).'),
  ('243','Command of Armed Forces','The Federal Government controls the Armed Forces; the President is their Supreme Commander.'),
  ('245','Functions of Armed Forces','To defend Pakistan against external aggression and, when called, act in aid of civil power.'),
  ('251','National language','Urdu is the national language. English may be used for official purposes until arrangements are made to replace it.'),
  ('260','Definitions','Defines terms used in the Constitution, including "Muslim" and "non-Muslim".')])])
part('sch','Schedules',[ch('',[
  ('Third Schedule','Oaths of office','The oaths taken by the President, Prime Minister, ministers, judges and members of the assemblies.'),
  ('Fourth Schedule','Legislative Lists','The Federal Legislative List, Part I and Part II. The Concurrent List was abolished by the 18th Amendment.')])])
json.dump({'reviewed':'2026-12-31','commits':C,'tree':T},open('public/atlas/constitution.json','w'),ensure_ascii=False,indent=1)
print(len(C),'commits', sum(len(c['arts']) for p in T for c in p['chapters']),'articles')
