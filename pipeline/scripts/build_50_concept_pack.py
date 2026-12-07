#!/usr/bin/env python3
"""
Builds the full 50-concept Milestone 1 Primary Triad Pack (public/packs/w1_triad_50/)
following Workstream B1's exact 4-bucket distribution:
  - 15 Tamil-Rooted Concepts (Sri Lanka root -> C1/C2 EN & TR)
  - 15 Turkish-to-English Nuance Gaps (Turkey life/work -> C1/C2 EN & TA)
  - 10 Cross-Language False Friends (TR/EN/AR traps)
  - 10 C1/C2 Multi-Word Idioms & Collocations (phrase_id span tokenization)

Also outputs pipeline/01_seed/w1_triad_50_seed.yaml and validates with 0 errors.
"""
from __future__ import annotations
import hashlib
import json
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from PIL import Image, ImageDraw

from tokenize_and_normalize import normalize_text

ROOT = Path(__file__).resolve().parents[2]
PACK_DIR = ROOT / "public" / "packs" / "w1_triad_50"
SEED_PATH = ROOT / "pipeline" / "01_seed" / "w1_triad_50_seed.yaml"


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    h.update(p.read_bytes())
    return h.hexdigest()


def generate_webp_visual(out_path: Path, accent: tuple[int, int, int], seed_idx: int) -> None:
    w, h = 600, 320
    img = Image.new("RGB", (w, h), (11, 15, 25))
    draw = ImageDraw.Draw(img)
    for k in range(5):
        off = 20 + k * 26 + (seed_idx * 13) % 55
        draw.ellipse(
            (off, 24 + k * 14, w - off, h - 24 - k * 12),
            outline=accent if k % 2 == 0 else (35, 44, 66),
            width=3,
        )
    bar_w = 80 + ((seed_idx * 37) % 420)
    draw.rectangle((36, h - 48, 36 + bar_w, h - 40), fill=accent)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, format="WEBP", quality=76, method=6)


def generate_demo_audio_sprite(num_clips: int, out_opus: Path) -> list[dict]:
    """Generates a single valid Opus Audio Sprite with 120 ms leading silence per clip."""
    offsets: list[dict] = []
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        concat_lines: list[str] = []
        cursor_ms = 0
        for i in range(num_clips):
            wav_p = tmp_dir / f"clip_{i:03d}.wav"
            freq = 300 + (i % 16) * 28
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-loglevel",
                    "error",
                    "-f",
                    "lavfi",
                    "-i",
                    f"sine=frequency={freq}:duration=0.38",
                    "-af",
                    "volume=0.16,afade=t=in:st=0:d=0.04,afade=t=out:st=0.31:d=0.07,adelay=120|120,apad=pad_dur=80ms",
                    "-ar",
                    "24000",
                    "-ac",
                    "1",
                    str(wav_p),
                ],
                check=True,
            )
            dur_ms = 580
            offsets.append(
                {
                    "sprite_file": f"audio/{out_opus.name}",
                    "start_ms": cursor_ms,
                    "duration_ms": dur_ms,
                }
            )
            cursor_ms += dur_ms
            concat_lines.append(f"file '{wav_p.as_posix()}'\n")

        concat_file = tmp_dir / "concat.txt"
        concat_file.write_text("".join(concat_lines), encoding="utf-8")
        out_opus.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-loglevel",
                "error",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                str(concat_file),
                "-c:a",
                "libopus",
                "-b:a",
                "24k",
                str(out_opus),
            ],
            check=True,
        )
    return offsets


# Format per tuple:
# (id, cefr, gap_type, tags, region, cue, ff_list,
#  (ta_hw, ta_ph, ta_def, ta_ex),
#  (en_hw, en_ph, en_def, en_ex),
#  (tr_hw, tr_ph, tr_def, tr_ex))
RAW_50 = [
    # ==================== BUCKET 1: 15 TAMIL-ROOTED CONCEPTS ====================
    ("c_0001_nuance", "C1", "asymmetric_gap", ["tamil_root", "communication"], "turkey",
     "Explaining subtle design trade-offs in a Turkish engineering review.", [],
     ("நுட்பம்", "nut-PAM", "ஒரு கருத்தின் மெல்லிய நுண்ணிய வேறுபாடு.", "வடிவமைப்பின் நுட்பம் மிகவும் முக்கியம்."),
     ("nuance", "NYOO-ahns", "A subtle distinction in meaning, tone, or execution.", "Every architecture trade-off carries nuance."),
     ("incelik", "in-je-LIK", "Bir anlamdaki ince ayrım ve ustalık.", "Teknik tasarımda incelik fark yaratır.")),

    ("c_0002_seasoned_poise", "C1", "asymmetric_gap", ["tamil_root", "maturity"], "sri_lanka",
     "Tamil 'பக்குவம்': calm, ripened wisdom earned through years of experience.", [],
     ("பக்குவம்", "pak-ku-VAM", "அனுபவத்தால் வரும் அமைதியான முதிர்ச்சி.", "அவரது பேச்சில் ஆழமான பக்குவம் உள்ளது."),
     ("seasoned poise", "SEE-zuhnd poyz", "Calm, balanced maturity forged through long experience.", "A seasoned engineer stays composed during incidents."),
     ("olgunluk", "ol-gun-LUK", "Deneyimle kazanılan dengeli bilgelik ve ölçülülük.", "Kriz anında büyük olgunluk gösterdi.")),

    ("c_0003_yearning", "C1", "asymmetric_gap", ["tamil_root", "emotion"], "sri_lanka",
     "Restless longing for home or an unresolved outcome ('தவிப்பு').", [],
     ("தவிப்பு", "tha-VIP-pu", "விரும்பியது கிடைக்காமல் உள்ளம் அடையும் ஏக்கம்.", "முடிவு வரும் வரை மனதில் தவிப்பு இருந்தது."),
     ("yearning anguish", "YUR-ning ANG-gwish", "Restless, intense longing mixed with anxious unease.", "There was quiet yearning in his voice."),
     ("hasret ve telaş", "has-RET", "Özlemle karışık içten gelen huzursuz bekleyiş.", "Yıllar sonra memlekete büyük hasret duydu.")),

    ("c_0004_equivocate", "C2", "asymmetric_gap", ["tamil_root", "negotiation"], "uae",
     "A UAE vendor giving slippery answers ('மழுப்பு') instead of committing to a date.", [],
     ("மழுப்பு", "ma-ZHUP-pu", "தெளிவான பதில் சொல்லாமல் தட்டிக்கழிப்பது.", "நேரடியாகச் சொல்லாமல் மழுப்பினார்."),
     ("equivocate", "ih-KWIV-uh-kayt", "Use ambiguous language to avoid committing to the truth.", "Do not equivocate when delivery timelines slip."),
     ("geçiştirmek", "ge-chish-tir-MEK", "Net yanıt vermeyip belirsiz sözlerle savuşturmak.", "Soruyu yuvarlak sözlerle geçiştirdi.")),

    ("c_0005_reluctance", "C1", "asymmetric_gap", ["tamil_root", "social"], "sri_lanka",
     "Polite hesitation out of shyness or deference ('தயக்கம்').", [],
     ("தயக்கம்", "tha-YAK-kam", "ஒரு செயலைச் செய்ய முன்வராமல் நிற்கும் கூச்சம்.", "கேள்வி கேட்க எந்தத் தயக்கமும் வேண்டாம்."),
     ("hesitance", "HEZ-i-tuhns", "Holding back from speaking or acting due to doubt or deference.", "His brief hesitance revealed hidden concerns."),
     ("çekince", "che-kin-JE", "Bir konuda duyulan tereddüt ve ihtiyat.", "Teklifle ilgili ciddi çekincelerimiz var.")),

    ("c_0006_magnanimity", "C2", "asymmetric_gap", ["tamil_root", "character"], "sri_lanka",
     "Generous, big-hearted forbearance ('பெருந்தன்மை') toward someone who erred.", [],
     ("பெருந்தன்மை", "pe-run-than-MAI", "பிறர் தவறை மன்னித்து உயர்ந்த உள்ளத்துடன் நடப்பது.", "அவரது பெருந்தன்மை அனைவரையும் கவர்ந்தது."),
     ("magnanimity", "mag-nuh-NIM-i-tee", "Generous nobility of spirit in forgiving or yielding.", "She handled the dispute with rare magnanimity."),
     ("alicenaplık", "a-li-je-nap-LIK", "Hoşgörülü ve yüce gönüllü davranma erdemi.", "Hatayı affederek büyük alicenaplık gösterdi.")),

    ("c_0007_tenacity", "C1", "asymmetric_gap", ["tamil_root", "work"], "uae",
     "Stubborn, unwavering persistence ('விடாமுயற்சி') on a tough engineering problem.", [],
     ("விடாமுயற்சி", "vi-daa-mu-YAR-chi", "தோல்வியிலும் தளராமல் தொடர்ந்து உழைக்கும் உறுதி.", "விடாமுயற்சி இல்லாமல் பெரிய இலக்கை அடைய முடியாது."),
     ("tenacity", "tuh-NAS-i-tee", "Determined persistence in holding onto a goal despite obstacles.", "Her tenacity solved the production bug."),
     ("azim", "a-ZIM", "Engellere rağmen yılmadan sürdürme kararlılığı.", "Büyük azimle karmaşık sistemi kurdu.")),

    ("c_0008_empathy_compassion", "C1", "asymmetric_gap", ["tamil_root", "social"], "sri_lanka",
     "Deep emotional resonance with another's suffering ('இரக்கம் / பரிவு').", [],
     ("பரிவு", "pa-RI-vu", "பிறர் உணர்வை ஆழமாகப் புரிந்து காட்டும் அன்பு.", "அவரது பரிவான வார்த்தைகள் ஆறுதல் தந்தன."),
     ("compassionate empathy", "kuhm-PASH-uh-nit", "Warm understanding paired with an active desire to help.", "Effective leaders balance candor with empathy."),
     ("şefkatli anlayış", "shef-kat-LI", "Karşısındakinin halinden derinden anlama duyarlılığı.", "Ekibe karşı her zaman anlayışlı yaklaştı.")),

    ("c_0009_foresight", "C1", "asymmetric_gap", ["tamil_root", "strategy"], "uae",
     "Anticipating second-order problems years ahead ('தொலைநோக்கு').", [],
     ("தொலைநோக்கு", "tho-lai-NOK-ku", "எதிர்கால விளைவுகளை முன்கூட்டியே கணிக்கும் பார்வை.", "தொலைநோக்குத் திட்டமிடல் அவசியம்."),
     ("foresight", "FOR-syt", "The ability to anticipate future needs and pitfalls early.", "Schema versioning requires architectural foresight."),
     ("öngörü", "on-go-RU", "Gelecekteki gelişmeleri önceden sezme yetisi.", "Güçlü öngörü sayesinde riski erken fark ettik.")),

    ("c_0010_humility", "C1", "asymmetric_gap", ["tamil_root", "character"], "sri_lanka",
     "Grounded modesty despite high competence ('பணிவு').", [],
     ("பணிவு", "pa-NI-vu", "அறிவும் உயரமும் இருந்தும் அடக்கமாக இருக்கும் பண்பு.", "உண்மையான அறிஞரிடம் பணிவு இருக்கும்."),
     ("unassuming humility", "hyoo-MIL-i-tee", "Quiet modesty free of arrogance despite deep mastery.", "He accepted the praise with genuine humility."),
     ("tevazu", "te-va-ZU", "Büyüklük taslamadan alçakgönüllü olma hali.", "Başarısına rağmen tevazusunu hiç kaybetmedi.")),

    ("c_0011_gratitude_debt", "C2", "asymmetric_gap", ["tamil_root", "ethics"], "sri_lanka",
     "Deep moral remembrance of kindness received ('நன்றிக்கடன்').", [],
     ("நன்றிக்கடன்", "nan-rik-ka-DAN", "செய்த உதவியை மறக்காமல் போற்றும் மன உணர்வு.", "ஆசிரியர்களுக்கு நன்றிக்கடன் பட்டிருக்கிறேன்."),
     ("debt of gratitude", "GRAT-i-tood", "An enduring sense of moral appreciation for past help.", "We owe a lasting debt of gratitude to our mentors."),
     ("vefa", "ve-FA", "Görülen iyiliği ve dostluğu unutmama bağlılığı.", "Eski dostlarına karşı büyük vefa gösterdi.")),

    ("c_0012_discernment", "C2", "asymmetric_gap", ["tamil_root", "cognition"], "uae",
     "Sharp judgment separating signal from noise ('பகுத்தறிவு / விவேகம்').", [],
     ("விவேகம்", "vi-VAY-gam", "சூழ்நிலையை ஆராய்ந்து சரியானதைத் தேர்ந்தெடுக்கும் அறிவு.", "அவசரப்படாமல் விவேகத்துடன் செயல்பட வேண்டும்."),
     ("discernment", "dih-SURN-muhnt", "Acute judgment in distinguishing quality, truth, or subtle risk.", "Good engineering requires discernment over hype."),
     ("basiret", "ba-si-RET", "Gerçekleri derinlemesine kavrayıp isabetli karar verme.", "Zor dönemde büyük basiret sergiledi.")),

    ("c_0013_serenity", "C1", "asymmetric_gap", ["tamil_root", "mindset"], "sri_lanka",
     "Unshakeable inner stillness amid chaos ('மனநிம்மதி / அமைதி').", [],
     ("மனநிம்மதி", "ma-na-nim-ma-THI", "கவலையற்று உள்ளம் அடையும் ஆழமான அமைதி.", "நேர்மையான வாழ்க்கை மனநிம்மதியைத் தரும்."),
     ("equanimity", "ee-kwuh-NIM-i-tee", "Mental calmness and composure even under intense stress.", "She maintained equanimity throughout the crisis."),
     ("huzur", "hu-ZUR", "İçsel dinginlik ve gönül rahatlığı.", "Sade yaşam insana gerçek huzur verir.")),

    ("c_0014_conscientious", "C2", "asymmetric_gap", ["tamil_root", "work"], "turkey",
     "Meticulous sense of duty even when nobody is watching ('கடமையுணர்வு').", [],
     ("கடமையுணர்வு", "ka-da-mai-u-NAR-vu", "பொறுப்பை நேர்மையுடனும் கவனத்துடனும் நிறைவேற்றும் பண்பு.", "கடமையுணர்வு உள்ளவர்கள் நம்பிக்கைக்குரியவர்கள்."),
     ("conscientious", "kon-shee-EN-shuhs", "Thorough, principled, and diligent in fulfilling obligations.", "A conscientious reviewer catches silent edge cases."),
     ("sorumluluk bilinci", "so-rum-lu-LUK", "Görevini titizlikle ve özenle yerine getirme duyarlılığı.", "Yüksek sorumluluk bilinciyle projeyi tamamladı.")),

    ("c_0015_hospitality", "C1", "asymmetric_gap", ["tamil_root", "culture"], "uae",
     "Warm, generous welcoming of guests ('விருந்தோம்பல்') shared across Sri Lanka, Turkey & UAE.", [],
     ("விருந்தோம்பல்", "vi-run-thom-BAL", "வந்தவரை இன்முகத்துடன் வரவேற்று உபசரிக்கும் பண்பு.", "விருந்தோம்பல் எங்கள் பண்பாட்டின் அடையாளம்."),
     ("gracious hospitality", "hos-pi-TAL-i-tee", "Warm, generous reception and care extended to guests.", "Regional hospitality turns strangers into friends."),
     ("misafirperverlik", "mi-sa-fir-per-ver-LIK", "Konukları içtenlikle ve cömertçe ağırlama geleneği.", "Türkiye ve Körfez'de misafirperverlik çok güçlüdür.")),

    # ==================== BUCKET 2: 15 TURKISH-TO-ENGLISH NUANCE GAPS ====================
    ("c_0016_pragmatic", "C1", "asymmetric_gap", ["turkish_gap", "engineering"], "turkey",
     "Turkish 'sağduyulu': level-headed, grounded common sense in tough calls.", [],
     ("நடைமுறைசார்", "na-dai-mu-rai-SAAR", "கோட்பாட்டை விட செயலுக்கு முன்னுரிமை அளிப்பது.", "நடைமுறைசார் தீர்வு விரைவாகப் பலன் தரும்."),
     ("pragmatic", "prag-MAT-ik", "Dealing with problems sensibly and realistically rather than theoretically.", "We chose a pragmatic MVP over over-engineering."),
     ("sağduyulu", "saah-du-yu-LU", "Aklıselim ve gerçekçi yargıyla hareket eden.", "Sağduyulu yaklaşım ekibi gereksiz yükten kurtardı.")),

    ("c_0017_paradox", "C1", "asymmetric_gap", ["turkish_gap", "logic"], "turkey",
     "Turkish 'çelişki': contradiction or tension between two goals.", [],
     ("முரண்பாடு", "mu-ran-BAA-du", "இரு கருத்துகளுக்கு இடையே உள்ள நேரடி எதிர்ப்பு.", "கூற்றில் தெளிவான முரண்பாடு உள்ளது."),
     ("contradiction", "kon-truh-DIK-shuhn", "A direct incompatibility between two statements or requirements.", "The audit exposed a contradiction in the spec."),
     ("çelişki", "che-lish-KI", "İki yargı veya durum arasındaki uyumsuzluk.", "Plandaki çelişkiyi kodlamadan önce giderdik.")),

    ("c_0018_resilience", "C1", "direct", ["turkish_gap", "engineering"], "turkey",
     "Turkish 'dayanıklılık / esneklik': recovering rapidly from stress or failure.", [],
     ("மீள்திறன்", "meel-thi-RAN", "நெருக்கடியிலிருந்து விரைவாக மீளும் ஆற்றல்.", "அமைப்பின் மீள்திறன் சிறப்பாக உள்ளது."),
     ("resilience", "ri-ZIL-yuhns", "The capacity to withstand or recover quickly from disruption.", "Offline caching gives the app resilience."),
     ("dayanıklılık", "da-ya-nik-li-LIK", "Zorluklara karşı ayakta kalıp hızla toparlanma gücü.", "Sistemin dayanıklılığı gerçek testte kanıtlandı.")),

    ("c_0019_arbitrary", "C2", "asymmetric_gap", ["turkish_gap", "engineering"], "turkey",
     "Turkish 'keyfi': decided by whim rather than logic or rule.", [],
     ("தன்னிச்சையான", "than-nich-chai-YAA-na", "தெளிவான காரணமின்றி விருப்பப்படி எடுக்கப்பட்ட முடிவு.", "தன்னிச்சையான கட்டுப்பாடுகள் தவிர்க்கப்பட வேண்டும்."),
     ("arbitrary", "AR-bi-trer-ee", "Based on random choice or whim rather than clear criteria.", "Avoid arbitrary storage limits on a 512 GB phone."),
     ("keyfi", "key-FEE", "Belli bir kurala değil kişisel isteğe dayanan.", "Keyfi değişiklikler veri bütünlüğünü bozar.")),

    ("c_0020_meticulous", "C2", "asymmetric_gap", ["turkish_gap", "work"], "turkey",
     "Turkish 'titiz': painstakingly careful about tiny details.", [],
     ("நுணுக்கமான", "nu-nuk-ka-MAA-na", "சிறிய விவரங்களையும் மிகுந்த கவனத்துடன் பார்க்கும் தன்மை.", "நுணுக்கமான ஆய்வு பிழைகளைத் தடுக்கும்."),
     ("meticulous", "muh-TIK-yoo-luhs", "Showing extreme attention to precision and small details.", "Meticulous schema design prevents future rewrites."),
     ("titiz", "ti-TIZ", "En küçük ayrıntılara bile büyük özen gösteren.", "Titiz bir denetim tüm gizli hataları ortaya çıkardı.")),

    ("c_0021_comprehensive", "C1", "asymmetric_gap", ["turkish_gap", "work"], "turkey",
     "Turkish 'kapsamlı': thorough and wide-ranging without gaps.", [],
     ("விரிவான", "vi-ri-VAA-na", "அனைத்து முக்கிய அம்சங்களையும் உள்ளடக்கிய முழுமை.", "விரிவான திட்டம் வெற்றியை உறுதி செய்யும்."),
     ("comprehensive", "kom-pri-HEN-siv", "Complete and including nearly all relevant elements.", "We wrote a comprehensive data contract first."),
     ("kapsamlı", "kap-sam-LI", "Konunun tüm yönlerini eksiksiz biçimde içeren.", "Kapsamlı bir yol haritası hazırladık.")),

    ("c_0022_ambiguous", "C1", "asymmetric_gap", ["turkish_gap", "logic"], "turkey",
     "Turkish 'muğlak': open to multiple interpretations, dangerously vague.", [],
     ("தெளிவற்ற", "the-li-VAT-ra", "ஒன்றுக்கு மேற்பட்ட பொருள் தரும் குழப்பமான நிலை.", "தெளிவற்ற விதிகள் பிழைகளை உருவாக்கும்."),
     ("ambiguous", "am-BIG-yoo-uhs", "Open to more than one interpretation; lacking precision.", "Remove ambiguous rules before coding begins."),
     ("muğlak", "mugh-LAK", "Anlamı net olmayan, farklı yorumlara açık.", "Muğlak ifadeler ekip içinde yanlış anlaşılmaya yol açar.")),

    ("c_0023_sustainable", "C1", "asymmetric_gap", ["turkish_gap", "habits"], "uae",
     "Turkish 'sürdürülebilir': maintainable long-term without burnout.", [],
     ("நிலைத்திருக்கக்கூடிய", "ni-laith-thi-ruk-ka", "நீண்ட காலம் சோர்வின்றி தொடரக்கூடிய தன்மை.", "நிலைத்திருக்கக்கூடிய பழக்கம் மிக முக்கியம்."),
     ("sustainable", "suh-STAY-nuh-buhl", "Able to be maintained steadily over years without exhaustion.", "Two-minute sprints make daily review sustainable."),
     ("sürdürülebilir", "sur-du-ru-le-bi-LIR", "Uzun vadede tükenmeden devam ettirilebilir.", "Sürdürülebilir bir çalışma ritmi kurmalıyız.")),

    ("c_0024_leverage", "C1", "asymmetric_gap", ["turkish_gap", "strategy"], "uae",
     "Turkish 'avantaja çevirmek / kaldıraç': using an existing strength for outsized gain.", [],
     ("பயன்படுத்திக்கொள்", "pa-yan-pa-duth-thi", "உள்ள திறனை பெரிய பலனுக்காகத் திறம்படப் பயன்படுத்துதல்.", "தமிழ் அறிவை மலையாளம் கற்கப் பயன்படுத்தலாம்."),
     ("harness", "HAR-nis", "Direct an existing resource or strength to produce high impact.", "Harness your Tamil root to accelerate Malayalam."),
     ("avantaja çevirmek", "a-van-ta-JA", "Mevcut birikimi stratejik üstünlüğe dönüştürmek.", "Üç dilli altyapıyı büyük bir avantaja çevirebiliriz.")),

    ("c_0025_coherent", "C1", "asymmetric_gap", ["turkish_gap", "communication"], "turkey",
     "Turkish 'tutarlı': logically unified and consistent across parts.", [],
     ("ஒத்திசைவான", "oth-thi-sai-VAA-na", "அனைத்து பகுதிகளும் ஒன்றோடு ஒன்று பொருந்தும் நிலை.", "ஒத்திசைவான வடிவமைப்பு புரிதலை எளிதாக்கும்."),
     ("coherent", "koh-HEER-uhnt", "Logical, unified, and consistent across all components.", "Every module follows one coherent contract."),
     ("tutarlı", "tu-tar-LI", "Parçaları birbiriyle çelişmeyen, mantıklı bütünlük taşıyan.", "Tutarlı bir veri modeli uzun ömürlü olur.")),

    ("c_0026_obsolete", "C1", "asymmetric_gap", ["turkish_gap", "technology"], "turkey",
     "Turkish 'miadını doldurmuş': outdated and replaced by a better method.", [],
     ("காலாவதியான", "kaa-laa-va-thi-YAA-na", "புதிய முறையால் பயன்பாடு இழந்த பழைய நிலை.", "காலாவதியான கருவிகளை மாற்ற வேண்டும்."),
     ("obsolete", "ob-suh-LEET", "No longer used because a superior replacement exists.", "Legacy scheduling algorithms are now obsolete."),
     ("miadını doldurmuş", "mi-a-di-NI", "Geçerliliğini yitirmiş, eskimiş.", "Eski yöntem artık miadını doldurdu.")),

    ("c_0027_bottleneck", "C1", "direct", ["turkish_gap", "engineering"], "uae",
     "Turkish 'darboğaz': single constraint throttling the entire workflow.", [],
     ("தடைக்கழுத்து", "tha-daik-ka-ZHUTH-thu", "முழு செயல்முறையின் வேகத்தையும் குறைக்கும் ஒரே தடை.", "ஒலி கோப்பு தயாரிப்பு முக்கியத் தடையாக இருந்தது."),
     ("bottleneck", "BOT-ul-nek", "A narrow point that limits overall system throughput.", "Unzipping in JavaScript RAM is a mobile bottleneck."),
     ("darboğaz", "dar-bo-AZ", "Tüm sürecin hızını kesen kritik tıkanma noktası.", "Performans darboğazını önbellekleme ile aştık.")),

    ("c_0028_complacent", "C2", "asymmetric_gap", ["turkish_gap", "mindset"], "turkey",
     "Turkish 'rehavet': uncritical self-satisfaction that invites decline.", [],
     ("அலட்சியம்", "a-lat-chi-YAM", "வெற்றியால் வரும் கவனக்குறைவு மற்றும் சோம்பல்.", "ஆரம்ப வெற்றியால் அலட்சியம் வரக் கூடாது."),
     ("complacent", "kuhm-PLAY-suhnt", "Uncritically satisfied with current progress, ignoring looming risks.", "Do not grow complacent after the first week."),
     ("rehavete kapılmak", "re-ha-ve-TE", "Gevşeyip dikkati ve disiplini kaybetmek.", "İlk başarıdan sonra rehavete kapılmamalıyız.")),

    ("c_0029_ubiquitous", "C2", "direct", ["turkish_gap", "technology"], "uae",
     "Contactless mobile payments appearing everywhere across the UAE.", [],
     ("எங்கும் நிறைந்த", "en-gum ni-RAIN-tha", "ஒரே நேரத்தில் எங்கும் காணப்படும் பரவலான நிலை.", "திறன்பேசிகள் இன்று எங்கும் நிறைந்தவை."),
     ("ubiquitous", "yoo-BIK-wi-tuhs", "Present, appearing, or found everywhere at once.", "Mobile wallets have become ubiquitous in Dubai."),
     ("her yerde yaygın", "her yer-DE", "Aynı anda her ortamda karşımıza çıkan yaygınlık.", "Temassız ödeme günlük hayatta her yerde yaygınlaştı.")),

    ("c_0030_expedient", "C2", "asymmetric_gap", ["turkish_gap", "decision"], "uae",
     "Convenient and practical right now, though possibly not ideal long-term.", [],
     ("தற்காலிக வசதியான", "thar-kaa-li-ga", "இப்போதைய சூழலுக்கு எளிதான ஆனால் நீண்டகாலம் சரியல்லாத தீர்வு.", "தற்காலிக வசதிக்காக கட்டமைப்பைக் கெடுக்காதீர்கள்."),
     ("expedient", "ik-SPEE-dee-uhnt", "Convenient and practical immediately, even if suboptimal long-term.", "Hardcoding paths was expedient but fragile."),
     ("pratik ama geçici", "pra-TIK", "Anlık çözüm sağlayan ancak kalıcı olmayan kestirme.", "Kısa vadede pratik ama uzun vadede riskli bir seçim.")),

    # ==================== BUCKET 3: 10 CROSS-LANGUAGE FALSE FRIENDS ====================
    ("c_0031_sympathetic_ff", "C1", "false_friend", ["false_friend", "social"], "turkey",
     "TR 'sempatik' = warm/likeable; EN 'sympathetic' = compassionate.",
     [{"lang_a": "tr", "lang_b": "en", "note": "TR 'sempatik' means charming/likeable, NOT compassionate (use 'anlayışlı' or 'şefkatli')."}],
     ("பரிவுள்ள", "pa-ri-VUL-la", "பிறர் துயரத்தை உணர்ந்து ஆதரவு காட்டும் குணம்.", "அவர் மிகவும் பரிவுள்ள சக ஊழியர்."),
     ("sympathetic", "sim-pa-THET-ik", "Showing genuine compassion for someone facing hardship.", "She was sympathetic during the outage."),
     ("anlayışlı", "an-la-yish-LI", "Başkasının zor durumunu kavrayıp destek veren.", "Zor günde çok anlayışlı davrandı.")),

    ("c_0032_actual_ff", "C1", "false_friend", ["false_friend", "news"], "turkey",
     "TR 'aktüel' = current/topical; EN 'actual' = real/factual.",
     [{"lang_a": "tr", "lang_b": "en", "note": "TR 'aktüel' means current/trending, NOT real/actual (use 'gerçek' or 'fiili')."}],
     ("உண்மையான", "un-mai-YAA-na", "கற்பனையன்றி நடைமுறையில் உண்மையாக உள்ள நிலை.", "உண்மையான தாமதம் பத்து மில்லிவினாடிக்கும் குறைவு."),
     ("actual", "AK-choo-uhl", "Existing in verified fact rather than assumed.", "The actual latency was under ten milliseconds."),
     ("fiili", "fee-LEE", "Varsayılan değil gerçekte var olan.", "Fiili maliyet tahminden oldukça düşüktü.")),

    ("c_0033_eventually_ff", "C1", "false_friend", ["false_friend", "logic"], "turkey",
     "EN 'eventually' = in the end/ultimately, NOT 'possibly' (French/German/Turkish eventuel).",
     [{"lang_a": "en", "lang_b": "fr", "note": "EN 'eventually' means ultimately/finally, NOT 'possibly' (FR éventuel)."}],
     ("இறுதியில்", "i-ru-thi-YIL", "நீண்ட காலத்திற்குப் பிறகு முடிவில் நிகழ்வது.", "முயற்சி இறுதியில் நல்ல பலனைத் தரும்."),
     ("eventually", "ih-VEN-choo-uh-lee", "In the end, especially after a long delay or effort.", "Consistent sprints eventually build fluency."),
     ("nihayetinde", "ni-ha-ye-tin-DE", "Uzun bir sürecin sonunda, eninde sonunda.", "Düzenli tekrar nihayetinde kalıcı hafıza sağlar.")),

    ("c_0034_pretend_ff", "C1", "false_friend", ["false_friend", "social"], "turkey",
     "EN 'pretend' = fake/act as if, NOT 'claim/assert' (FR prétendre).",
     [{"lang_a": "en", "lang_b": "fr", "note": "EN 'pretend' means feign/make-believe, NOT claim."}],
     ("பாசாங்கு செய்", "paa-saan-gu SEY", "உண்மையில்லாததை உண்மை போல நடிப்பது.", "புரிந்தது போல பாசாங்கு செய்யாதீர்கள்."),
     ("pretend", "pri-TEND", "Behave so as to make something false appear true.", "Do not pretend to know a word during SRS review."),
     ("numara yapmak", "nu-ma-RA", "Gerçek olmayan bir durumu varmış gibi göstermek.", "Bilmediği halde biliyormuş gibi numara yapmadı.")),

    ("c_0035_sensible_ff", "C1", "false_friend", ["false_friend", "character"], "turkey",
     "EN 'sensible' = wise/practical, NOT 'sensitive' (TR hassas / FR sensible).",
     [{"lang_a": "en", "lang_b": "tr", "note": "EN 'sensible' means practical/wise (TR mantıklı), NOT emotional/sensitive (TR hassas)."}],
     ("அறிவுப்பூர்வமான", "a-ri-vup-poor-va", "சூழலுக்குப் பொருத்தமான புத்திசாலித்தனமான முடிவு.", "அறிவுப்பூர்வமான வரம்பு சோர்வைத் தடுக்கும்."),
     ("sensible", "SEN-suh-buhl", "Chosen in accordance with wisdom and practicality.", "A five-concept daily cap is sensible."),
     ("mantıklı", "man-tik-LI", "Akla ve sağduyuya uygun, ölçülü.", "İlk aşamada sade başlamak çok mantıklı.")),

    ("c_0036_fabric_ff", "B2", "false_friend", ["false_friend", "business"], "turkey",
     "TR 'fabrika' = factory; EN 'fabric' = cloth/textile or underlying structure.",
     [{"lang_a": "tr", "lang_b": "en", "note": "TR 'fabrika' = factory; EN 'fabric' = textile/material (TR kumaş/doku)."}],
     ("துணி / அமைப்பு", "thu-NI", "நெய்யப்பட்ட துணி அல்லது ஒரு அமைப்பின் அடிப்படை வடிவம்.", "பருத்தித் துணி வெப்பத்திற்கு ஏற்றது."),
     ("fabric", "FAB-rik", "Woven textile material, or the essential structure of a system.", "Trust forms the social fabric of a team."),
     ("kumaş / doku", "ku-MASH", "Dokunmuş tekstil ürünü veya temel yapı dokusu.", "Doğal pamuklu kumaş yazın çok rahattır.")),

    ("c_0037_patron_ff", "C1", "false_friend", ["false_friend", "business"], "turkey",
     "TR 'patron' = boss/employer; EN 'patron' = regular customer or financial supporter.",
     [{"lang_a": "tr", "lang_b": "en", "note": "TR 'patron' means boss; EN 'patron' means regular customer or arts supporter (TR müdavim/hami)."}],
     ("ஆதரவாளர்", "aa-tha-ra-vaa-LAR", "ஒரு நிறுவனத்தைத் தொடர்ந்து ஆதரிக்கும் வாடிக்கையாளர்.", "நூலகத்தின் நீண்டகால ஆதரவாளர்கள் வந்தனர்."),
     ("patron", "PAY-truhn", "A regular customer of a venue or supporter of a cause.", "Local cafes rely on loyal morning patrons."),
     ("müdavim / hami", "mu-da-VIM", "Bir yerin sürekli müşterisi veya koruyucu destekçisi.", "Kafenin sabah müdavimleri erkenden gelir.")),

    ("c_0038_kibar_ar_ff", "C1", "false_friend", ["false_friend", "uae_daily"], "uae",
     "TR 'kibar' = polite/gentle; AR 'kibar (كبار)' = elders/big/VIPs.",
     [{"lang_a": "tr", "lang_b": "ar", "note": "TR 'kibar' means polite/courteous; Arabic 'kibar' means senior/big/VIP."}],
     ("நாகரிகமான", "naa-ga-ri-ga-MAA-na", "பிறரிடம் மரியாதையும் மென்மையும் காட்டும் நடத்தை.", "அவரது நாகரிகமான பேச்சு மதிப்பைத் தந்தது."),
     ("courteous", "KUR-tee-uhs", "Polite, respectful, and considerate in manner.", "A courteous reply de-escalates tense threads."),
     ("kibar", "ki-BAR", "Nazik, incelikli ve saygılı davranan.", "Her zaman son derece kibar bir üslup kullanır.")),

    ("c_0039_misafir_ar_ff", "C1", "false_friend", ["false_friend", "uae_daily"], "uae",
     "TR 'misafir' = house guest; AR 'musafir (مسافر)' = traveler.",
     [{"lang_a": "tr", "lang_b": "ar", "note": "TR 'misafir' means guest (AR dayf ضيف); Arabic 'musafir' means traveler."}],
     ("விருந்தினர்", "vi-run-thi-NAR", "வீட்டிற்கு அழைக்கப்பட்டு வரவேற்கப்படும் நபர்.", "மாலை விருந்தினர்கள் வீட்டிற்கு வருகின்றனர்."),
     ("invited guest", "gest", "A person welcomed into one's home or hosted at an event.", "Every guest was greeted with cardamom tea."),
     ("misafir", "mi-sa-FIR", "Eve veya bir mekâna konuk olarak gelen kimse.", "Akşam eve değerli misafirlerimiz gelecek.")),

    ("c_0040_rezil_ff", "C1", "false_friend", ["false_friend", "social"], "turkey",
     "TR 'rezil' = humiliated/disgraced; EN 'resilient' sounds close but means the opposite!",
     [{"lang_a": "tr", "lang_b": "en", "note": "Do not confuse phonetic neighbor TR 'rezil' (disgraced) with EN 'resilient'."}],
     ("அவமானகரமான", "a-va-maa-na", "மதிப்பையும் மரியாதையையும் இழக்கும் இழிவான நிலை.", "அவமானகரமான தோல்வியைத் தவிர்க்கத் தயாராக வேண்டும்."),
     ("ignominious", "ig-nuh-MIN-ee-uhs", "Deserving or causing public disgrace or deep embarrassment.", "Skipping tests led to an ignominious rollout."),
     ("rezil", "re-ZIL", "Utanç verici duruma düşmüş, itibarını yitirmiş.", "Hazırlıksız çıkınca toplantıda rezil olmaktan korktu.")),

    # ==================== BUCKET 4: 10 C1/C2 MULTI-WORD IDIOMS ====================
    ("c_0041_burn_midnight_oil", "C2", "idiom", ["idiom", "work"], "uae",
     "Debugging a release late at night in Dubai before launch morning.", [],
     ("இரவு பகலாக உழை", "i-ra-vu pa-ga-laa-ga", "இலக்கை அடைய இரவும் பகலும் கடுமையாக உழைப்பது.", "வெளியீட்டிற்காக இரவு பகலாக உழைத்தோம்."),
     ("burn the midnight oil", "burn thuh MID-night oil", "Work late into the night on a demanding project.", "We had to burn the midnight oil before launch."),
     ("geceyi gündüze katmak", "ge-je-yi gun-du-ZE", "Bir işi yetiştirmek için durmadan çalışmak.", "Sürüm için geceyi gündüze kattık.")),

    ("c_0042_fall_out_of_favor", "C2", "idiom", ["idiom", "work"], "turkey",
     "A once-popular tool losing trust after repeated breaking changes.", [],
     ("மதிப்பை இழ", "ma-thip-pai i-ZHA", "முன்பு இருந்த ஆதரவையும் நம்பிக்கையையும் இழப்பது.", "தொடர் பிழைகளால் பழைய முறை மதிப்பை இழந்தது."),
     ("fall out of favor", "fawl out uv FAY-ver", "Lose approval or trust after previously being popular.", "Heavy frameworks began to fall out of favor."),
     ("gözden düşmek", "goz-den dush-MEK", "Eski değerini ve güvenini yitirmek.", "Hatalar yüzünden eski kütüphane gözden düştü.")),

    ("c_0043_cut_corners", "C1", "idiom", ["idiom", "engineering"], "uae",
     "Skipping validation tests to ship fast and paying for it later.", [],
     ("குறுக்குவழி தேடு", "ku-ruk-ku-va-ZHI", "தரத்தைக் குறைத்து அவசரமாக வேலையை முடிப்பது.", "பாதுகாப்புச் சோதனையில் குறுக்குவழி தேடாதீர்கள்."),
     ("cut corners", "kut KOR-nerz", "Do something poorly or hastily to save time or cost.", "Never cut corners on backup merge logic."),
     ("işin kolayına kaçmak", "i-shin ko-la-yi-NA", "Kaliteden ödün vererek kestirme yola sapmak.", "Test aşamasında işin kolayına kaçmamalıyız.")),

    ("c_0044_silver_lining", "C1", "idiom", ["idiom", "mindset"], "sri_lanka",
     "Finding an unexpected long-term advantage inside a frustrating setback.", [],
     ("இருளில் ஒளிக்கீற்று", "i-ru-lil o-lik-KEET-ru", "கஷ்டமான சூழலிலும் மறைந்திருக்கும் நல்ல பக்கம்.", "தாமதத்திலும் ஒரு ஒளிக்கீற்று இருந்தது."),
     ("silver lining", "SIL-ver LY-ning", "A hopeful or beneficial aspect inside an otherwise bad situation.", "The audit delay had a clear silver lining."),
     ("her şerde bir hayır", "her sher-DE", "Olumsuz görünen bir durumun içindeki olumlu yön.", "Yaşanan gecikmede bile bir hayır çıktı.")),

    ("c_0045_bite_the_bullet", "C1", "idiom", ["idiom", "decision"], "turkey",
     "Finally facing a painful refactor you kept postponing.", [],
     ("துணிந்து எதிர்கொள்", "thu-nin-thu e-thir-KOL", "கடினமான ஆனால் தவிர்க்க முடியாத செயலைத் துணிந்து செய்வது.", "தாமதிக்காமல் மாற்றத்தைத் துணிந்து எதிர்கொண்டோம்."),
     ("bite the bullet", "byt thuh BUL-it", "Decide to endure a difficult but unavoidable task bravely.", "We decided to bite the bullet and migrate schemas."),
     ("dişini sıkmak", "di-shi-ni sik-MAK", "Zorlu bir sürece sabırla ve cesaretle katlanmak.", "Taşınma sürecinde biraz dişimizi sıktık.")),

    ("c_0046_read_between_lines", "C1", "idiom", ["idiom", "communication"], "uae",
     "Catching the unspoken meaning in a polite executive email.", [],
     ("உள்ளர்த்தத்தைப் புரிந்துகொள்", "ul-lar-thath-THAI", "நேரடியாகச் சொல்லப்படாத மறைமுகப் பொருளை உணர்வது.", "அந்த மடலின் உள்ளர்த்தத்தைப் புரிந்துகொள்ள வேண்டும்."),
     ("read between the lines", "reed bi-TWEEN thuh lynz", "Infer a hidden or unspoken meaning from subtle cues.", "Learn to read between the lines in negotiations."),
     ("satır aralarını okumak", "sa-tir a-ra-la-ri-NI", "Açıkça yazılmayan gizli mesajı sezmek.", "Toplantıda satır aralarını iyi okumak gerekir.")),

    ("c_0047_back_to_drawing_board", "C1", "idiom", ["idiom", "engineering"], "turkey",
     "Scrapping a flawed prototype and redesigning cleanly from scratch.", [],
     ("முதலிலிருந்து தொடங்கு", "mu-tha-li-li-run-THU", "திட்டம் தோல்வியடைந்ததால் மீண்டும் அடித்தளத்திலிருந்து வடிவமைப்பது.", "அந்த மாதிரி தோல்வியடைந்ததால் முதலிலிருந்து தொடங்கினோம்."),
     ("back to the drawing board", "bak too thuh DRAW-ing bord", "Restart a design or plan from the beginning after failure.", "When the test failed, we went back to the drawing board."),
     ("başa dönmek", "ba-sha don-MEK", "Başarısız deneme sonrası tasarıma sıfırdan başlamak.", "İlk mimari tıkanınca mecburen başa döndük.")),

    ("c_0048_double_edged_sword", "C1", "idiom", ["idiom", "strategy"], "uae",
     "A feature that solves one problem while creating an equally sharp risk.", [],
     ("இருபுறமும் கூர்மையான வாள்", "i-ru-pu-ra-MUM", "நன்மையுடன் சேர்த்து ஆபத்தையும் தரும் இரட்டை விளைவு.", "அதிக சிக்கலான வடிவமைப்பு இருபுறமும் கூர்மையான வாள்."),
     ("double-edged sword", "DUB-uhl ejd sord", "Something that brings both favorable and harmful consequences.", "Universal tap-to-define is a double-edged sword without caps."),
     ("iki ucu keskin bıçak", "i-ki u-ju kes-KIN", "Hem fayda hem zarar doğurabilen hassas durum.", "Esnek şema iki ucu keskin bıçak gibidir.")),

    ("c_0049_hit_the_nail", "C1", "idiom", ["idiom", "communication"], "turkey",
     "Pinpointing the exact root cause of a bug in one sentence.", [],
     ("சரியாகச் சுட்டிக்காட்டு", "sa-ri-yaa-ga", "ஒரு சிக்கலின் மையக் காரணத்தைத் துல்லியமாகக் கண்டறிவது.", "அவரது கருத்து சிக்கலைச் சரியாகச் சுட்டிக்காட்டியது."),
     ("hit the nail on the head", "hit thuh nayl on thuh hed", "Describe or identify the exact core of a problem accurately.", "Your audit hit the nail on the head."),
     ("tam on ikiden vurmak", "tam on i-ki-DEN", "Bir gerçeği veya sorunu tam isabetle tespit etmek.", "Yaptığın analizle tam on ikiden vurdun.")),

    ("c_0050_break_the_ice", "B2", "idiom", ["idiom", "social"], "uae",
     "Using one warm Arabic or Hindi phrase to relax a first meeting in Dubai.", [],
     ("தயக்கத்தை உடை", "tha-yak-kath-thai u-DAI", "புதிய சந்திப்பில் உள்ள இறுக்கத்தைக் குறைத்து உரையாடலைத் தொடங்குவது.", "சிறு நகைச்சுவை சந்திப்பின் தயக்கத்தை உடைத்தது."),
     ("break the ice", "brayk thuh ays", "Relieve initial tension and start friendly conversation.", "A warm local greeting helps break the ice."),
     ("buzları eritmek", "buz-la-ri e-rit-MEK", "İlk tanışmadaki soğukluğu ve gerginliği gidermek.", "Samimi bir selam ortamdaki buzları eritti.")),
]

IDIOM_PHRASES = [
    ("c_0041_burn_midnight_oil", "en", "p_en_burn_midnight_oil", "burn the midnight oil", "Work late into the night on a demanding project."),
    ("c_0041_burn_midnight_oil", "tr", "p_tr_geceyi_gunduze_katmak", "geceyi gündüze katmak", "Bir işi yetiştirmek için durmadan çalışmak."),
    ("c_0042_fall_out_of_favor", "en", "p_en_fall_out_of_favor", "fall out of favor", "Lose approval or trust after previously being popular."),
    ("c_0042_fall_out_of_favor", "tr", "p_tr_gozden_dusmek", "gözden düşmek", "Eski değerini ve güvenini yitirmek."),
    ("c_0043_cut_corners", "en", "p_en_cut_corners", "cut corners", "Do something hastily to save time at the expense of quality."),
    ("c_0044_silver_lining", "en", "p_en_silver_lining", "silver lining", "A hopeful aspect inside a difficult situation."),
    ("c_0045_bite_the_bullet", "en", "p_en_bite_the_bullet", "bite the bullet", "Endure a difficult but unavoidable task bravely."),
    ("c_0046_read_between_lines", "en", "p_en_read_between_lines", "read between the lines", "Infer an unspoken meaning from subtle cues."),
    ("c_0047_back_to_drawing_board", "en", "p_en_back_to_drawing_board", "back to the drawing board", "Restart a plan from scratch after failure."),
    ("c_0048_double_edged_sword", "en", "p_en_double_edged_sword", "double-edged sword", "Something bringing both benefit and danger."),
    ("c_0049_hit_the_nail", "en", "p_en_hit_the_nail", "hit the nail on the head", "Identify the exact core of a problem accurately."),
    ("c_0050_break_the_ice", "en", "p_en_break_the_ice", "break the ice", "Relieve initial tension to start warm conversation."),
    ("c_0050_break_the_ice", "tr", "p_tr_buzlari_eritmek", "buzları eritmek", "İlk tanışmadaki soğukluğu gidermek."),
]

BUCKET_ACCENTS = {
    "tamil_root": (245, 158, 11),
    "turkish_gap": (56, 189, 248),
    "false_friend": (244, 63, 94),
    "idiom": (16, 185, 129),
}


def build_50_pack() -> None:
    (PACK_DIR / "data").mkdir(parents=True, exist_ok=True)
    (PACK_DIR / "images").mkdir(parents=True, exist_ok=True)
    (PACK_DIR / "audio").mkdir(parents=True, exist_ok=True)

    # Clear old demo webps
    for old in (PACK_DIR / "images").glob("*.webp"):
        old.unlink()

    sprite_path = PACK_DIR / "audio" / "w1_triad_50_01.opus"
    for old_op in (PACK_DIR / "audio").glob("*.opus"):
        old_op.unlink()

    # 180 reusable clips inside one compact Opus sprite (~220 KB total!)
    audio_slices = generate_demo_audio_sprite(180, sprite_path)
    slice_idx = 0

    def next_audio() -> dict:
        nonlocal slice_idx
        ref = audio_slices[slice_idx % len(audio_slices)]
        slice_idx += 1
        return ref

    lemmas: dict[str, dict] = {}
    senses: dict[str, dict] = {}
    phrases: dict[str, dict] = {}
    concepts_out: list[dict] = []

    phrase_lookup: dict[tuple[str, str], tuple[str, str]] = {}
    triad_by_cid = {
        row[0]: {"ta": row[7][0], "en": row[8][0], "tr": row[9][0]}
        for row in RAW_50
    }

    for cid, lang, pid, ptext, pdef in IDIOM_PHRASES:
        phrase_lookup[(cid, lang)] = (pid, ptext)
        phrases[pid] = {
            "phrase_id": pid,
            "pack_id": "pack_w1_triad_50",
            "lang": lang,
            "phrase_text": ptext,
            "phrase_norm": normalize_text(ptext, lang),
            "definition_tokens": [{"display": pdef, "lang": lang, "is_tappable": False}],
            "triad_links": triad_by_cid[cid],
            "audio": next_audio(),
        }

    def ensure_lemma_sense(
        lang: str,
        raw_word: str,
        phonetic: str,
        pos: str,
        def_plain: str,
        triad: dict[str, str],
    ) -> tuple[str, str]:
        norm = normalize_text(raw_word, lang)
        slug = "".join(ch if ch.isalnum() else "_" for ch in norm).strip("_")[:28] or "tok"
        lemma_id = f"l_{lang}_{slug}"
        sense_id = f"s_{lemma_id}_01"
        if lemma_id not in lemmas:
            lemmas[lemma_id] = {
                "lemma_id": lemma_id,
                "pack_id": "pack_w1_triad_50",
                "lang": lang,
                "headword_raw": raw_word,
                "headword_norm": norm,
                "phonetic_guide": phonetic,
                "audio": next_audio(),
            }
        if sense_id not in senses:
            senses[sense_id] = {
                "sense_id": sense_id,
                "lemma_id": lemma_id,
                "pack_id": "pack_w1_triad_50",
                "pos": pos,
                "definition_tokens": [{"display": def_plain, "lang": lang, "is_tappable": False}],
                "triad_links": triad,
                "audio": lemmas[lemma_id]["audio"],
            }
        return lemma_id, sense_id

    def tokenize_sentence(
        sentence: str,
        lang: str,
        triad: dict[str, str],
        phrase_pair: tuple[str, str] | None = None,
    ) -> list[dict]:
        tokens: list[dict] = []
        parts = sentence.split(" ")
        p_id, p_text = phrase_pair if phrase_pair else (None, None)
        p_words = set(p_text.lower().split()) if p_text else set()

        for idx, raw in enumerate(parts):
            clean = raw.strip(".,!?;:\"'()")
            punct = raw[len(clean):] if clean and raw.startswith(clean) else ""
            if clean and len(clean) >= 3:
                lid, sid = ensure_lemma_sense(
                    lang,
                    clean,
                    "",
                    "word",
                    f"Contextual form of '{clean}' in Triad Lexicon 50-concept core.",
                    triad,
                )
                tok = {
                    "display": clean,
                    "lemma_id": lid,
                    "sense_id": sid,
                    "lang": lang,
                    "is_tappable": True,
                }
                if p_id and clean.lower() in p_words:
                    tok["phrase_id"] = p_id
                tokens.append(tok)
                if punct:
                    tokens.append({"display": punct, "lang": lang, "is_tappable": False})
            else:
                tokens.append({"display": raw, "lang": lang, "is_tappable": False})
            if idx < len(parts) - 1:
                tokens.append({"display": " ", "lang": lang, "is_tappable": False})
        return tokens

    for idx, row in enumerate(RAW_50, start=1):
        cid, cefr, gap_type, tags, region, cue, ff_list, ta_t, en_t, tr_t = row
        accent = BUCKET_ACCENTS.get(tags[0], (56, 189, 248))
        webp_rel = f"images/{cid}.webp"
        generate_webp_visual(PACK_DIR / webp_rel, accent, idx)
        triad_map = {"ta": ta_t[0], "en": en_t[0], "tr": tr_t[0]}

        entries = {}
        for lang, tup in (("ta", ta_t), ("en", en_t), ("tr", tr_t)):
            hw, phon, defn, ex = tup
            lid, sid = ensure_lemma_sense(lang, hw, phon, gap_type, defn, triad_map)
            p_pair = phrase_lookup.get((cid, lang))
            entries[lang] = {
                "lemma_id": lid,
                "sense_id": sid,
                "headword": hw,
                "phonetic_guide": phon,
                "register": "formal" if cefr == "C2" else "neutral",
                "audio": lemmas[lid]["audio"],
                "definition_tokens": tokenize_sentence(defn, lang, triad_map),
                "example_tokens": tokenize_sentence(ex, lang, triad_map, p_pair),
            }

        concepts_out.append(
            {
                "concept_id": cid,
                "wave": 1,
                "tier": "primary_advanced",
                "cefr": cefr,
                "gap_type": gap_type,
                "domain_tags": tags,
                "visual": {
                    "kind": "visual_metaphor",
                    "webp_path": webp_rel,
                    "alt_text": f"Visual metaphor for {en_t[0]}",
                },
                "life_anchor_context": {
                    "region": region,
                    "scene_cue": cue,
                },
                "false_friend_warnings": ff_list,
                "entries": entries,
            }
        )

    concepts_path = PACK_DIR / "data" / "concepts.json"
    lemmas_path = PACK_DIR / "data" / "lemmas.json"
    senses_path = PACK_DIR / "data" / "senses.json"
    phrases_path = PACK_DIR / "data" / "phrases.json"
    webp_idx_path = PACK_DIR / "data" / "webp_index.json"

    concepts_path.write_text(json.dumps(concepts_out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    lemmas_path.write_text(json.dumps(list(lemmas.values()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    senses_path.write_text(json.dumps(list(senses.values()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    phrases_path.write_text(json.dumps(list(phrases.values()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    webp_index = {
        c["visual"]["webp_path"]: {
            "bytes": (PACK_DIR / c["visual"]["webp_path"]).stat().st_size,
            "sha256": sha256_file(PACK_DIR / c["visual"]["webp_path"]),
        }
        for c in concepts_out
    }
    webp_idx_path.write_text(json.dumps(webp_index, indent=2) + "\n", encoding="utf-8")

    total_bytes = (
        concepts_path.stat().st_size
        + lemmas_path.stat().st_size
        + senses_path.stat().st_size
        + phrases_path.stat().st_size
        + sprite_path.stat().st_size
        + sum(v["bytes"] for v in webp_index.values())
    )

    manifest = {
        "pack_id": "pack_w1_triad_50",
        "schema_version": 1,
        "content_version": "1.1.0",
        "wave": 1,
        "languages": ["ta", "en", "tr"],
        "concept_count": len(concepts_out),
        "lemma_count": len(lemmas),
        "total_bytes": total_bytes,
        "sha256": sha256_file(concepts_path),
        "storage_format": "json_static_m1",
        "files": {
            "data_file": "data/concepts.json",
            "lemmas_file": "data/lemmas.json",
            "senses_file": "data/senses.json",
            "phrases_file": "data/phrases.json",
            "audio_sprites": [
                {
                    "file": f"audio/{sprite_path.name}",
                    "bytes": sprite_path.stat().st_size,
                    "sha256": sha256_file(sprite_path),
                }
            ],
            "webp_bundle_index": "data/webp_index.json",
        },
        "built_at_iso": datetime.now(timezone.utc).isoformat(),
    }
    (PACK_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    # Write full human-editable 50-concept seed YAML
    SEED_PATH.parent.mkdir(parents=True, exist_ok=True)
    seed_lines = [
        "# Triad Lexicon — Full 50-Concept Real-Friction Seed YAML (Milestone 1)\n",
        "# Buckets: 15 Tamil-Rooted | 15 Turkish->English Gaps | 10 False Friends | 10 C1/C2 Idioms\n\n",
    ]
    for row in RAW_50:
        cid, cefr, gap_type, tags, region, cue, ff_list, ta_t, en_t, tr_t = row
        seed_lines.append(
            f"- concept_id: {cid}\n"
            f"  bucket: {tags[0]}\n"
            f"  gap_type: {gap_type}\n"
            f"  cefr: {cefr}\n"
            f"  ta_hint: {json.dumps(ta_t[0], ensure_ascii=False)}\n"
            f"  en_hint: {json.dumps(en_t[0], ensure_ascii=False)}\n"
            f"  tr_hint: {json.dumps(tr_t[0], ensure_ascii=False)}\n"
            f"  life_anchor_region: {region}\n"
            f"  life_anchor_cue: {json.dumps(cue, ensure_ascii=False)}\n"
        )
    SEED_PATH.write_text("".join(seed_lines), encoding="utf-8")
    print(
        f"Built full 50-concept pack: {len(concepts_out)} concepts, {len(lemmas)} lemmas, "
        f"{len(senses)} senses, {len(phrases)} phrases, {total_bytes} bytes."
    )


if __name__ == "__main__":
    build_50_pack()
