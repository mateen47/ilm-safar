import json, os, sys
from PIL import Image
S = sys.argv[1]; out = sys.argv[2]
a = json.load(open('imgdl/credits.json')); b = json.load(open('imgdl2/credits.json'))
for k in ['history/war-1948', 'history/war-1965', 'history/war-1971', 'islam/ainjalut', 'constitution/oneunit1955', 'constitution/a27-2025']:
    a.pop(k, None); b.pop(k, None)
src = {k: ('imgdl', v) for k, v in a.items()}
src.update({k: ('imgdl2', v) for k, v in b.items()})
CAP = {
 'history/partition': 'A 1909 map of British India by religion: green for Muslim, pink for Hindu. Partition in 1947 followed the Muslim-majority areas in the north-west and east.',
 'history/kargil': 'The mountains near Dras, one of the coldest inhabited places in the world. The Kargil conflict of 1999 was fought on peaks like these, above 4,000 m.',
 'history/ww1': 'French soldiers leave their trench to attack at the Battle of Verdun, 1916. Trench warfare made the First World War a long war of attrition.',
 'history/ww2': 'German Stuka dive bombers over the Eastern Front. Air power played a bigger part in the Second World War than in any war before it.',
 'history/ussr-1991': 'Mikhail Gorbachev, the last leader of the Soviet Union. His reforms, glasnost (openness) and perestroika (restructuring), came before its break-up in 1991.',
 'history/africa-1960': 'Colonial empires in 1945, coloured by ruler: red for Britain, dark blue for France. In 1960 alone, 17 African countries became independent.',
 'history/korea': 'US Marines break out through Chinese lines from the Chosin Reservoir in North Korea, in the bitter winter of 1950.',
 'history/seato-cento': 'CENTO members in green: Pakistan, Iran, Turkey, Iraq (until 1959) and the United Kingdom. It began as the Baghdad Pact in 1955.',
 'history/cold-war': 'The Berlin Wall in 1986. Built in 1961 to divide East and West Berlin, it became the symbol of the Cold War until it fell in 1989.',
 'history/afghan': 'Afghan mujahideen in the mountains of Kunar. Pakistan hosted millions of Afghan refugees during the Soviet war of 1979 to 1989.',
 'history/iran-iraq': 'An Iranian soldier in a gas mask. Chemical weapons were used in the Iran–Iraq War of 1980 to 1988.',
 'history/gulf-1991': 'US fighter jets fly over Kuwaiti oil wells set on fire by the retreating Iraqi army in 1991.',
 'islam/birth': 'Masjid al-Haram in Makkah today, around the Ka‘bah. The Prophet ﷺ was born in Makkah in about 570 CE, the Year of the Elephant.',
 'islam/revelation': 'Jabal al-Nour, the Mountain of Light, near Makkah. The Cave of Hira, where the first revelation came in 610 CE, is near its top.',
 'islam/taif': 'The city of Taif, in the mountains south-east of Makkah, seen from Jabal al-Hada.',
 'islam/hijrah': 'Masjid Quba, near Madinah: the first mosque in Islam, built when the Prophet ﷺ arrived on the Hijrah in 622 CE.',
 'islam/badr': 'The town of Badr today, between Makkah and Madinah. The Battle of Badr was fought nearby in 624 CE (2 AH).',
 'islam/uhud': 'Mount Uhud, north of Madinah, where the Battle of Uhud took place in 625 CE (3 AH).',
 'islam/khaybar': 'Old mud-brick houses in the oasis of Khaybar, about 150 km north of Madinah.',
 'islam/makkah': 'The Ka‘bah in Masjid al-Haram. After the Conquest of Makkah in 630 CE, the idols around it were removed.',
 'islam/tabuk': 'The old fortress of Tabuk, in north-west Arabia, on the road to Syria.',
 'islam/farewell': 'Pilgrims cover the plain and the Mount of Mercy (Jabal al-Rahmah) at Arafat, where the Farewell Sermon was given in 632 CE.',
 'islam/abubakr': 'Masjid an-Nabawi in Madinah, with the Green Dome. Abu Bakr (RA) and Umar (RA) are buried there beside the Prophet ﷺ.',
 'islam/umar': 'The Mosque of Umar in Jerusalem, named after Umar (RA), who received the keys of the city in 637 CE.',
 'islam/uthman': 'A page from an early Qur’an in Kufic script. Uthman (RA) had the Qur’an written out in one standard copy and sent to the main cities.',
 'islam/ali': 'The Great Mosque of Kufa in Iraq. Ali (RA) made Kufa his capital.',
 'islam/karbala': 'The shrine of Imam Husain (RA) in Karbala, Iraq, where he was martyred in 680 CE (61 AH).',
 'islam/umayyad': 'The Umayyad Mosque in Damascus, the Umayyad capital, completed in about 715 CE.',
 'islam/spain': 'The Great Mosque of Córdoba from the air, begun in 785 CE when Córdoba was the capital of Muslim Spain.',
 'islam/abbasid': 'The spiral minaret (Malwiya) of the Great Mosque of Samarra, built by the Abbasids in the 850s.',
 'islam/salahuddin': 'The Dome of the Rock in Jerusalem, built in 691 CE. Salahuddin Ayyubi took Jerusalem back in 1187.',
 'islam/sindh': 'Banbhore, near Karachi: the ruins of the port thought to be Debal, where Muhammad bin Qasim landed in 711–712 CE.',
 'islam/ghazni': 'The citadel of Ghazni in Afghanistan, capital of Mahmud of Ghazni, who led 17 campaigns into India.',
 'islam/delhi': 'Qutb Minar in Delhi, begun by Qutbuddin Aibak, founder of the Delhi Sultanate, in about 1199.',
 'islam/mughal': 'Badshahi Mosque in Lahore, built by the Mughal emperor Aurangzeb in 1673.',
 'islam/ottoman': 'The Süleymaniye Mosque in Istanbul, built for Suleiman the Magnificent by the architect Sinan in 1557.',
 'islam/safavid': 'The Shah Mosque on Naqsh-e Jahan Square in Isfahan, the Safavid capital, built under Shah Abbas I.',
 'constitution/goi1935': 'Royal arms of the United Kingdom (1901–1952). The Government of India Act 1935 was passed by the British Parliament.',
 'constitution/iia1947': 'Quaid-e-Azam Muhammad Ali Jinnah in 1945. He became Pakistan’s first Governor-General under the Indian Independence Act.',
 'constitution/objres1949': 'Liaquat Ali Khan, Pakistan’s first Prime Minister, who moved the Objectives Resolution in March 1949.',
 'constitution/bogra1953': 'Prime Minister Muhammad Ali Bogra (left) with US President Eisenhower in the White House.',
 'constitution/dissolve1954': 'Malik Ghulam Muhammad, Governor-General from 1951 to 1955, who dissolved the first Constituent Assembly.',
 'constitution/c1956': 'The cover of the Constitution of the Islamic Republic of Pakistan, 1956: the first time the country was called an Islamic Republic.',
 'constitution/ml1958': 'General Ayub Khan, who became Chief Martial Law Administrator in 1958 and then President.',
 'constitution/c1962': 'Pakistan’s state emblem from 1954 to 1972, with its motto in both Urdu and Bengali scripts, because East Pakistan was part of the country.',
 'constitution/ml1969': 'General Yahya Khan, who took over from Ayub Khan in March 1969.',
 'constitution/lfo1970': 'Results of the 1970 election by constituency. The Awami League won almost every seat in East Pakistan; the PPP led in the West.',
 'constitution/interim1972': 'Zulfikar Ali Bhutto, President under the Interim Constitution of 1972 and Prime Minister under the 1973 Constitution.',
 'constitution/c1973': 'The state emblem of Pakistan. Its scroll carries the motto Iman, Ittehad, Nazm: Faith, Unity, Discipline.',
 'constitution/ml1977': 'General Muhammad Zia-ul-Haq, who imposed martial law on 5 July 1977 and ruled until 1988.',
 'constitution/a8-1985': 'Muhammad Khan Junejo, Prime Minister from 1985 to 1988, when Parliament passed the Eighth Amendment.',
 'constitution/a13-1997': 'Nawaz Sharif, whose government passed the Thirteenth and Fourteenth Amendments in 1997.',
 'constitution/ml1999': 'General Pervez Musharraf, who took power on 12 October 1999 and later became President.',
 'constitution/lfo2002': 'Results of the 2002 general election by constituency, the first under the Legal Framework Order.',
 'constitution/em2007': 'The long march on Ferozpur Road, Lahore, in March 2009, part of the lawyers’ movement that got the judges removed in 2007 restored.',
 'constitution/lift2007': 'Results of the February 2008 general election by constituency.',
 'constitution/a18-2010': 'Senator Raza Rabbani, who chaired the committee that drafted the Eighteenth Amendment.',
 'constitution/a19-2011': 'The emblem of the Supreme Court of Pakistan. The Nineteenth Amendment changed how its judges are appointed.',
 'constitution/a20-2012': 'The emblem of the Election Commission of Pakistan, which the Twentieth Amendment made more independent.',
 'constitution/a25-2018': 'The former flag of FATA, the tribal areas merged into Khyber Pakhtunkhwa in 2018.',
 'constitution/a26-2024': 'The Supreme Court of Pakistan in Islamabad. The Twenty-sixth Amendment changed how its Chief Justice is chosen.',
}
os.makedirs(out + '/img', exist_ok=True)
res = {}; total = 0
for k, (d, v) in sorted(src.items()):
    assert k in CAP, k
    im = Image.open(os.path.join(d, v['file']))
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA'); bg = Image.new('RGBA', im.size, (243, 239, 228, 255)); bg.alpha_composite(im); im = bg
    im = im.convert('RGB'); im.thumbnail((720, 720))
    name = 'img/' + k.replace('/', '-') + '.webp'
    im.save(os.path.join(out, name), 'WEBP', quality=72, method=6)
    total += os.path.getsize(os.path.join(out, name))
    res[k] = dict(src=name, caption=CAP[k], credit=v['artist'], license=v['license'], page=v['page'])
missing = set(CAP) - set(res)
assert not missing, missing
json.dump(res, open(os.path.join(out, 'images.json'), 'w'), ensure_ascii=False, indent=1)
print(len(res), 'images', total // 1024, 'KB')
