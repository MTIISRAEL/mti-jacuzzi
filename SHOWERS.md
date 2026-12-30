# מעקב מקלחונים: הלשונית השלישית

לשונית שלישית ליד "מעקב ג'קוזי" ו"מעקב ספא", באותו אתר ובאותו בסיס נתונים. הזמנות מקלחונים נשמרות באוסף `orders` עם `kind: 'shower'`.

כל הקוד של המקלחונים נמצא בקבצים נפרדים: `shower.js` ו-`shower.css`. ב-`app.js` יש רק נקודות חיבור (מסומנות `SH.` ו-`kindOf(o) === 'shower'`). כך שיחות הספא והג'קוזי יכולות לשנות את `app.js` בלי לגעת במקלחונים, וההפך.

## איך הזמנה זזה

השלבים אושרו ב-10/12/2026. הזמנים הם ימי עבודה, הערכה ראשונה (בחוזה מובטחת אספקה תוך 21 ימי עסקים).

| שלב | מקום | מי לוחץ | זמן תקן | מה נשאל בלחיצה |
|---|---|---|---|---|
| תיאום מדידה | מדידה ואישור | משרד | 3 | מועד המדידה |
| מדידה וחוזה | מדידה ואישור | אלי (מודד) / משרד | 2 | קישור ל-PDF של המדידה |
| אישור לקוח | מדידה ואישור | משרד | 3 | — |
| הזמנת זכוכית | זכוכית ופרזול | משרד | 1 | מפעל החיסום, מס' הזמנה אצלו, מתי הזכוכית צפויה |
| פרזול מהמחסן | זכוכית ופרזול | מחסן אשדוד / משרד | 2 | — |
| ממתין לזכוכית | זכוכית ופרזול | משרד / מחסן | 7 | (נרשם תאריך הקבלה) |
| תיאום הרכבה | הרכבה | משרד | 2 | מועד ההרכבה, שם המרכיב |
| ממתין להרכבה | הרכבה | מרכיב (המשרד או אלי מסמנים) | 3 | — |
| הורכב | — | — | — | אחרי זה אפשר לפתוח קריאת שירות |

כל שלב מוגדר ב-`STAGES` שבראש `shower.js`.

## מה יש בהזמנה

- **פרטים**: מס' הזמנה / רכש, חנות (לא חובה), לקוח, טלפון, עיר, כתובת, סוכן, עובי זכוכית (8 / 10), מודד (ברירת מחדל: אלי), מועד מדידה.
- **רשימת מקלחונים** (עד 30): חדר, מבנה (טקסט חופשי עם הצעות כמו "פינתי 2 קבועים 2 דלתות"), רוחב, גובה, סוג זכוכית, גימור פרזול, ציפוי ננו. סוגי הזכוכית והגימורים לקוחים מהטופס של אלי.
- **בהמשך הדרך** (בעריכת ההזמנה): קישור ל-PDF, מפעל החיסום ומספר ההזמנה אצלו, מתי הזכוכית צפויה, מועד ההרכבה ומרכיב. אותם שדות נשאלים גם בלחיצה על השלב.
- **תגים בכרטיס**: מועד מדידה, "זכוכית צפויה" (אדום אם התאריך עבר), מועד הרכבה ומרכיב, "קריאת שירות פתוחה".
- **מספר סידורי**: אין. ההזמנה מזוהה במספר ההזמנה / הרכש.
- **סיבות עיכוב**: השטח לא מוכן, ממתין ללקוח, חסר פרזול, זכוכית פגומה, או סיבה אחרת.

## קריאת שירות

בהזמנה שהורכבה יש כפתור "פתיחת קריאת שירות" עם תיאור. כל עוד היא פתוחה, היא מופיעה בראש לשונית המקלחונים בתיבה "קריאות שירות פתוחות", ובכרטיס יש תג. "השירות בוצע" סוגר אותה. שתי הפעולות נרשמות בהיסטוריה.

## תפקיד חדש: מודד מקלחונים (`measurer`)

לאלי. רואה רק את לשונית המקלחונים ומסמן "נמדד והחוזה נחתם" ו"המקלחון הורכב". הוא לא פותח הזמנות ולא מוחק.
מוסיפים אותו במסך **משתמשים** (כתובת ה-Gmail שלו, תפקיד "מודד מקלחונים").
**צריך לפרסם את `firestore.rules` המעודכן ב-Firebase Console** (Firestore → Rules): נוסף שם `measurer` לרשימת מי שמעדכן הזמנות. בלי זה, הלחיצות של אלי לא יישמרו.

## שלב 2: טופס המדידה של אלי בתוך המערכת

הוחלט (10/12/2026) להעביר את טופס המדידה לתוך המערכת במקום הכלי ב-Apps Script. עד אז אלי ממשיך בכלי שלו, ובשלב "מדידה וחוזה" מדביקים קישור ל-PDF שנשמר בדרייב.
מה צריך לבנות (לפי `claude/showers/eli-measurement-tool.md`):
- שליפת פגישות "מדידה" מהיומן "יומן מדידות ומרכיב מקלחונים", כדי שההזמנה תיפתח לבד.
- שרטוט ביד (עט) לכל מקלחון, ועד 8 תמונות.
- החוזה בשטח: תנאים, בדיקת טווח פתיחת הדלת, הצהרה וחתימה, תשלום, מיופה כוח.
- PDF, וקישור לאישור מרחוק של הלקוח.

פתוח לפני שבונים:
- **תמונות וחתימות**: Firestore לא מתאים לתמונות. האפשרויות הן Firebase Storage (דורש חבילת התשלום Blaze, עם עלות זניחה בכמויות האלה) או שמירה בדרייב כמו היום.
- **דף האישור ללקוח בכלי הנוכחי**: בפרויקט "MTI – אישור לקוחות" קובץ הקוד כמעט ריק. אם הדף עובד היום, זה רק כי הפריסה רצה על גרסה שמורה ישנה. **אסור לפרוס אותו מחדש** עד שמחליפים אותו (הקוד המלא נמצא ב-"Copy of MTI – אישור לקוחות").
- מאיפה מגיע הפרזול (מחסן אשדוד? גל מערכות?) ואם צריך לו רשימת ליקוט עם מק"טים, כמו קיט הג'קוזי.
- האם המרכיבים החיצוניים צריכים גישה (לראות את ההזמנות שלהם ולסמן "הורכב"), או שהמשרד מסמן בשבילם.

## החלטות מ-10/12/2026 (אחרי השלב הראשון)

- **מסך לכל אחד:**
  - mglass (אלי, מודד) עובד בטאבלט. הוא רואה רק את העבודה שלו: המדידות שהוא צריך לבצע, קריאות שירות ואיסופים.
  - sglass (משרד המקלחונים) רואה את כל תהליך המקלחונים. בינתיים נשארים לו גם ג'קוזי וספא, ויורידו אם יתברר שזה מיותר.
- **יומן:** קובעים מדידה במערכת, והמערכת מוסיפה אותה ליומן "יומן מדידות ומרכיב מקלחונים". חשוב שהמערכת והיומן יהיו מסונכרנים.
- **דמי מדידה:** לרשום בכל הזמנה סכום, אם שולם ואיך.
- **מדידה שלא נסגרה:** מסלול נפרד ללקוח שנמדד ולא הזמין. המשרד מטפל בו (מעקב וחזרה ללקוח).
- **שירות:** אפשר לפתוח קריאת שירות גם למקלחון ישן שלא נמצא במערכת.
- **איסופים:** משימה של אלי שלא קשורה להזמנה, למשל "איסוף מגל מערכות" עם רשימת חלקים.
- **הרכבה:** רק מרכיב חיצוני.
- **בשטח:** אלי ממלא טופס מדידה, מעלה תמונות, ומחתים את הלקוח על הטאבלט, או שולח לו לאישור ב-WhatsApp. הפרטים יוגדרו בשיחה הבאה.

## נבנה ב-10/12/2026 (שלב 1 של ההחלטות)

- **שלבים:**
  - "תיאום מדידה": המשרד קובע תאריך, שעה, דמי מדידה (ברירת מחדל 150 ₪), מי גובה, והערות לאלי.
  - "ממתין למדידה": מופיע במסך של אלי.
  - אחרי המדידה אלי מסמן איך שולם וכמה, אם יש שינוי מההזמנה ומה השתנה, אם הלקוח סגר, וקישור ל-PDF.
- **לקוח שלא סגר:** ההזמנה עוברת ל"נמדד ולא נסגר", בלשונית "נמדדו ולא נסגרו" של המשרד. משם יש שתי אפשרויות: "הלקוח סגר, ממשיכים" (לאישור לקוח), או "הלקוח ויתר" (ההזמנה נסגרת ומסומנת "בוטל").
- **שינוי מההזמנה:** מופיע למשרד בתיבה "מדידות עם שינוי מההזמנה: לעדכן את החנות", עד שלוחצים "עדכנתי את החנות".
- **המסך של אלי** (תפקיד "מודד מקלחונים", בטאבלט): העבודה שלו לפי יום. בכל משימה כפתור Waze, חיוג, סכום לגבייה והערות.
  - מדידה: מה למדוד, "המדידה בוצעה", "יש בעיה" (נרשם כעיכוב אצל המשרד).
  - קריאת שירות: "השירות בוצע".
  - איסוף: "נאסף".
  - מנהל יכול לראות את המסך הזה בכפתור "המסך של אלי".
- **כפתורים חדשים למשרד בלשונית המקלחונים:**
  - "+ שירות למקלחון ישן": כרטיס עם קריאת שירות, בלי הזמנה.
  - "+ איסוף": מאיפה, תאריך, מה לאסוף. נשמר באוסף `wtasks`, שהכלל שלו פורסם ב-Firebase.
- **קריאת שירות:** אפשר לקבוע לה תאריך ושעה לאלי.
- **המשתמשים שהוגדרו:**
  - mti.mglass@gmail.com (אלי): מודד מקלחונים.
  - mti.sglass@gmail.com: משרד.

## טופס המדידה ויומן Google (10/12/2026, החלפת הכלי של אלי ב-Apps Script)

**טופס המדידה** (`shower-form.js`) נפתח במסך של אלי בכפתור "פתיחת טופס מדידה".
- **בכל מקלחון:** חדר, מבנה, רוחב, גובה, זכוכית, פרזול, ננו, שרטוט ביד (אצבע או עט), עד 8 תמונות (מוקטנות ל-1280 פיקסל), והערות.
- **בטופס כולו:** עובי זכוכית ותאריך, בדיקת טווח פתיחת הדלת, שינוי לעומת ההזמנה, האם נסגר, דמי מדידה (איך שולם וכמה), התנאים, מי חותם (לקוח, קבלן, מעצב/אדריכל, אחר) ושם החותם.
- **שמירה:**
  - "הלקוח חתם, שמירה וסיום": חתימה על הטאבלט, וההזמנה עוברת ישר ל"הזמנת זכוכית".
  - "שליחה ללקוח לחתימה ב-WhatsApp": ההזמנה עוברת ל"ממתין לחתימת הלקוח", ונפתח WhatsApp עם קישור `?w=<token>`. בקישור הלקוח רואה את המקלחונים, השרטוטים והתנאים, וחותם באצבע. כשהוא חותם, ההזמנה עוברת לבד ל"הזמנת זכוכית".
  - "שמירת טיוטה": שומר בלי להעביר שלב.
  - "לא נסגר": ההזמנה עוברת ל"נמדד ולא נסגר".
- **רק אלי מסיים מדידה.** בשלב "ממתין למדידה" אין למשרד (וגם לא למנהל) כפתור מעבר, רק הסבר. ההחלטה ב-10/12/2026: המדידה עוברת לאלי, והוא ממלא את כל הפרטים לפני שזה חוזר למשרד.
- **התמונות, השרטוטים והחתימה** נשמרים ב-`orders/<id>/media/<mid>` (JPEG קטן, מסמך לכל תמונה). העותק של הלקוח נשמר ב-`wapprovals/<token>`. הכללים של שניהם פורסמו ב-Firebase.
- **בכרטיס ההזמנה:** "טופס המדידה (הדפסה / PDF)" מדפיס את הטופס המלא, עם שרטוטים, תמונות, תנאים וחתימה. כל עוד הלקוח לא חתם, יש "שליחה שוב ב-WhatsApp" והקישור.
- **התנאים** (`TERMS` בראש `shower-form.js`) הם טיוטה ראשונה שנכתבה מהנקודות בכלי של אלי: אטימות, קידוח, מוכנות השטח, 21 ימי עסקים, דמי ביטול 250 ₪. **מאיר צריך לעבור על הנוסח.**
- **בלי קליטה:** אם אין קליטה בשמירה, מופיעה הודעה, והטופס נשאר פתוח עד שמנסים שוב. עדיין אין שמירה במכשיר שנשארת גם אחרי שסוגרים את הדף.

**יומן Google** (`shower-cal.js`): היומן "יומן מדידות ומרכיב מקלחונים" (mti.revital@gmail.com).
- **חיבור:** בלשונית המקלחונים, במסך של המשרד, לוחצים "חיבור ליומן". Google מבקש הרשאה ליומן (calendar.events). האפליקציה לא מאומתת אצל Google, ולכן מופיע "Google hasn't verified this app": לוחצים Advanced ואז Go to. ההרשאה נשמרת בדף לשעה בערך. הפעלת Calendar API בפרויקט mti-orders נעשתה ב-10/12/2026.
- **מהמערכת ליומן:**
  - מדידה בשלב "ממתין למדידה", קריאת שירות פתוחה עם תאריך, ואיסוף עם תאריך נכתבים ליומן ("מדידה- חנות - לקוח - עיר", כתובת, טלפון, מקלחונים, הערות, דמי מדידה).
  - שינוי במערכת מעדכן את האירוע תוך כמה שניות.
- **מהיומן למערכת:** כל 3 דקות נבדק אם הזיזו את השעה ביומן. אם כן, המועד בהזמנה מתעדכן.
- **ייבוא מהיומן:** פגישות "מדידה" מהיום והלאה (60 יום) שעוד לא במערכת נפתחות כהזמנות בשלב "ממתין למדידה", אחרי אישור ברשימה. נלקחים מהן חנות, לקוח, עיר, טלפון, רכש, ודמי מדידה (150 אם לא כתוב אחרת, ו"בלי תשלום" אם כתוב שאין צורך). הטקסט של הפגישה ביומן לא משתנה.

## מה הוזמן ומה נמדד (10/12/2026)

- **מידות לא חובה בתיאום:** כשמתאמים מדידה אין חובה למלא מידות. אפשר להוסיף אותן אחר כך ב"עריכת פרטי ההזמנה". אלי יכול לשנות כל פרט בטופס, כי המדידה שלו קובעת.
- **ההזמנה המקורית נשמרת:** בשמירה הראשונה של טופס המדידה נשמר עותק של המקלחונים כפי שהוזמנו (`ordered`). בטופס, מתחת לכל מקלחון, אלי רואה "בהזמנה: …".
- **שינוי מההזמנה מסומן לבד** (`diffShowers` ב-`shower.js`) כשמשתנה אחד מאלה:
  - מבנה, זכוכית, פרזול או ננו.
  - מספר המקלחונים.
  - מידה, ב-5 ס"מ או יותר. לפי מאיר: הפרש של 2-3 ס"מ לא משפיע על המחיר, ו-5 ס"מ כבר עולה תוספת.
- **הפרש קטן מ-5 ס"מ:** מוצג בהשוואה בלבד, בלי התראה.
- **שינוי מהותי:** נכנס ל"שינוי מההזמנה" עם פירוט, ומופיע במשרד ברשימה "לעדכן את החנות", גם אם אלי לא סימן.
- **בכרטיס:** ליד כל שינוי מופיע מה שהוזמן, מחוק. שינוי מהותי מסומן באדום.
- **ב-PDF:** טבלה עם עמודות "נמדד" ו"הוזמן", והשורות שהשתנו צבועות.

## אותה שפה כמו MTI Glass Designer (10/12/2026)

ב-Designer שירה ורויטל מתכננות את הזכוכית לייצור. האתר: mti-designer.s3-website.us-east-2.amazonaws.com. ממצאים מלאים ב-`claude/showers/glass-designer.md`.
- **לא נוגעים ב-Designer:** לא כותבים אליו ולא מתחברים אליו. אבא ואקרם בנו אותו (החלטה של מאיר). רק העתקנו את הרשימות שלו.
- **הרשימות בטופס הן הרשימות שלו:** סוג זכוכית, צבע פרזול, עובי 6/8/10, וציפוי ננו (ללא / חד צדדי / דו צדדי).
  - שם ישן מהכלי של אלי עם אותה משמעות (למשל "שקופה" = "שקוף", "ניקל מבריק" = "ניקל") נחשב זהה בהשוואה.
  - "לבן", "ניקל מט", "אנטי סאן אפור" ו"אנטי סאן חום" לא קיימים ב-Designer, אבל לבקשת מאיר הם נשארו בסוף הרשימות.
- **מידות במ"מ, לפי צדדים**, כמו ב-Designer: שמאל, חזית, ימין. לכל צד: קיר או זכוכית ואורך, ובנוסף גובה. השדות הם `lt`/`lw`, `bt`/`bw`, `rt`/`rw` ו-`h`.
  - מידה ישנה בס"מ (300 ומטה) נספרת ×10 בהשוואה.
  - סף השינוי המהותי הוא 50 מ"מ.
- **סדר השורות בטופס המודפס כמו במסך הפרויקט ב-Designer:** עובי, צבע פרזול, סוג זכוכית, ציפוי, ואחר כך הצדדים. כך שירה מעתיקה בלי לחפש.

## מבנה מרשימה סגורה, במודל של ה-Designer (10/12/2026)

מאיר ביקש ללמוד לעומק את ה-Designer, ולמנוע מבנים לא הגיוניים. הממצאים המלאים נמצאים ב-`claude/showers/glass-designer.md`.
- **המודד בוחר מבנה מרשימה סגורה** (`TPL` ב-`shower.js`), ויש כפתור "הפוך (מראה)". אין יותר הרכבה חופשית של חלקים.
  - **חזית:**
    - דלת על הקיר + קבוע.
    - קבוע + דלת.
    - דלת בלבד.
    - קבוע + דלת + קבוע.
    - קבוע + 2 דלתות + קבוע.
    - 2 דלתות.
    - הרמוניקה.
    - אמבטיון / דופן קבועה.
  - **פינתי:**
    - קבוע + דלת בכל צד (כניסה בפינה).
    - צד קבוע + דלת וקבוע.
    - צד קבוע + קבוע ודלת.
    - צד קבוע + דלת.
  - **הזזה:**
    - קבוע + דלת נגררת.
    - פינתי עם דלת נגררת.
    - אצלנו יש למבני הזזה גם בחירת מערכת: צינור / CNC / מסילה מוסתרת. ב-Designer עוד אין הזזה, ומאיר רוצה להוסיף שם.
- **מידות כמו ב-Designer:** רוחב חזית, עומק אחד (שמאל = ימין) וגובה אחד, במ"מ.
  - השדות: `bw`, `d` ו-`h`, ובנוסף `tpl` (המבנה) ו-`mir` (הפוך).
  - בשמירה מתעדכנים גם השדות הישנים (`lt`/`lw`…, `struct`), כדי שההשוואה להזמנה והמסכים הישנים ימשיכו לעבוד.
- **החלקים נקבעים לפי המבנה**, עם אותיות כמו ב-Designer: צד שמאל, אחר כך החזית ואחר כך צד ימין, משמאל לימין במבט מבחוץ.
  - הדלתות וכיוון הידיות נקבעים לבד.
  - גובה הדלת הוא הגובה פחות 15.
  - רוחב ריק = אוטומטי, החלוקה השווה של מה שנשאר.
  - לכל חלק אפשר להוסיף, רק אם צריך:
    - שיפוע במ"מ, עם כיוון;
    - חיתוך: רוחב, גובה, מרחק מלמטה וכיוון.
  - השדה: `pv[i]` לפי סדר האותיות.
- **הנקודה האדומה** (`dx`, `dy`, `dd`): הנקודה הפנימית שממנה מתוכננת הזכוכית, כדי שהמודד והמתקין ידברו באותה שפה.
  - X נמדד מהקיר השמאלי או מהימני, ו-Y מהקיר האחורי.
  - כשהשדות ריקים, הנקודה היא בפינה הפנימית ליד הדלת: X = רוחב החזית, Y = העומק.
  - בפינתי: בפינה שבה הזכוכיות נפגשות.
- **מבט על (`planSvg`) כמו ב-Designer:**
  - קיר אחורי למעלה, קירות מקווקווים, חלקי זכוכית עם האותיות.
  - דלת פתוחה החוצה עם קו הסיבוב שלה. דלת נגררת עם חץ. הרמוניקה בזיגזג.
  - הנקודה האדומה, עם ה-X וה-Y שלה.
- **ה-PDF:**
  - שורות בסדר של ה-Designer: מבנה, צבע פרזול, סוג זכוכית, ציפוי, רוחב, עומק, גובה, הנקודה האדומה.
  - אחריהן טבלת חלקים: אות, צד, סוג, רוחב, גובה, ידית, שיפוע, חיתוך. אלה בדיוק הנתונים ששירה מקלידה.
- **בדיקה:** פרויקט 3362 מה-Designer נבנה אצלנו מחדש, ויצא זהה:
  - A=510, B=296 (דלת, ידית ימין), C=533 (דלת, ידית שמאל), D=380.
  - הנקודה: 913 מהקיר הימני ו-806 מהקיר האחורי.
- **השרטוט החופשי** נשאר רק מאחורי הכפתור "+ שרטוט ידני".
- **בלי שם המודד על המסך** (מאיר, 10/12/2026): המודד יכול להיות כל אחד. בכותרת כתוב "מודד מקלחונים", ובמסכים כתוב "המודד" במקום "אלי".

## דגמים מהקטלוג, היטל ופרזול (13/12/2026)

- **המבנה הוא דגם מהקטלוג** (מאיר: "שיהיו מספרי דגמים במבנה"):
  - אלה 51 הדגמים MTI-718 עד MTI-882, אותם מספרים כמו במחשבון של החנויות ובקטלוג הדיגיטלי (`mti-glass-configurator`, `shared/catalog-data.js`).
  - הדגמים מקובצים לפי הקטגוריות שלהם: חזיתי, פינתי, אמבטיון חלקי / מלא חזיתי / מלא פינתי, הזזה צינור / CNC / מסילה מוסתרת.
  - החלקים של כל דגם, במונחי ה-Designer, נקראו מהתמונה שלו (`מקלחונים/2D`). מערכת ההזזה נקבעת לפי הדגם.
  - הזמנות שנשמרו לפי הרשימה הראשונה (`f_…`, `c_…`, `x_…`) ממשיכות להיפתח ולהיות מצוירות.
- **היטל (`elevSvg`)** ליד המבט על, כמו ה-Side View וה-Manufacture Report של ה-Designer:
  - כל זכוכית במבט מבחוץ, לפי סדר האותיות.
  - לכל חלק: רוחב וגובה, ולדלת צירים וידית.
  - דלת נגררת עם חץ. שיפוע מוצג כפינה עליונה מונמכת, וחיתוך כשקע בתחתית.
  - ההיטל מופיע בטופס, בכרטיס, ב-PDF ובדף הלקוח.
- **אזהרת ס"מ:** כשמידה קטנה מ-300, הטופס מזהיר שכנראה היא בס"מ. כל המידות במ"מ.
- **פרזול שהמודד מציין**, כי ב-Designer שירה מוסיפה אותו ידנית:
  - **לכל דלת:** ידית כפתור / ידית ישרה / מתלה מגבת (`hd`).
  - **לכל קבוע:**
    - זוויות לקיר / לזכוכית (`cl`);
    - מוט תמיכה: לקיר 45° / לקיר 90° / לזכוכית / לזכוכית U מסתובב (`sb`);
    - מתלה מגבת (`tw`).
  - השמות תואמים את האביזרים ב-Designer: buttonHandle / straightHandle / hanger, G_W_90_clamp / G_G_90_clamp, supportBar עם support1–4.
  - **בציור:** הפרזול מופיע בהיטל (בגובה 945 מהרצפה, כמו ב-Designer). המוט מופיע גם במבט על. ב-PDF יש לו עמודת "פרזול" בטבלת החלקים.

- **חפיפה בהזזה** (מאיר, 13/12/2026): בהזזה הזכוכיות עולות אחת על השנייה ב-30 מ"מ לכל דלת נגררת.
  - סך הזכוכיות הוא הפתח + 30 מ"מ לכל דלת נגררת. למשל, לפתח של 1800 צריך 1830 זכוכית.
  - הרוחב האוטומטי של החלקים כבר כולל את החפיפה (`SLIDE_OVERLAP`), והטופס מציג אותה למודד.
- **הנקודה האדומה בהזזה** (מאיר, 13/12/2026): הנקודה נמצאת על הזכוכית הקבועה ולא על הדלת. ברירת המחדל היא הפינה הפנימית בצד של הקבוע הראשון.
- **דלת נגררת** (מאיר, 13/12/2026):
  - הידית נמצאת בצד ההפוך לכיוון ההזזה. דלת שנגררת שמאלה מקבלת ידית בצד ימין.
  - ברירת המחדל היא ידית כפתור, ואפשר לשנות.
- **זוויות בקבוע** (מאיר, 13/12/2026):
  - כל קבוע מקבל כברירת מחדל 2 זוויות בכל קצה שנוגע בקיר (G_W_90_clamp) או בזכוכית של הצד השני (G_G_90_clamp).
  - קבוע באמצע, בין שני חלקים, לא מקבל זוויות.
  - המודד יכול לבחור "בלי זוויות" (`cl: 'none'`).

## הזמנה מול מדידה (מאיר, 14/12/2026)
- מה שהחנות רשמה הוא מידה כללית; אחרי המדידה יש אמת אחת — המדידה. השרטוטים, השורות בכרטיס, ה-PDF ודף הלקוח מראים רק את מה שנמדד. אין יותר מידה מחוקה ליד מידה.
- מה שהחנות מכרה נשמר בצד (o.ordered) ומוצג במשרד בקופסה נפרדת "מה החנות מכרה", עם המחיר לפי ההזמנה ולפי המדידה.
- ההשוואה לפי מה שקובע מחיר בקטלוג הדיגיטלי (catalog.mtibath.co.il, shared/catalog-data.js — נטען מהאתר, לא מועתק): דגם, מדרגת רוחב, עומק (בדגם פינתי), מדרגת גובה, זכוכית, צבע פרזול, ננו, חיתוכים, מתלה מגבת/ידית מוארכת. מידה בין מדרגות מעוגלת למטה. שינוי במחיר לצרכן = שינוי לעדכן את החנות.
- אם הקטלוג לא נטען: משווים לפי מדרגות של 5 ס"מ בלי מחיר.
- **בלי מחירים על המסך** (מאיר, 14/12/2026): המחיר מהקטלוג רק מחליט אם יש שינוי. בשום מקום לא מוצג ₪ — לא בקופסה, לא בהתראה ולא ב-PDF. מוצג רק מה השתנה (דגם, מדרגת רוחב/עומק/גובה, זכוכית, צבע, ננו, חיתוכים, מתלה מגבת).
- **בלי מחירים על המסך** (מאיר, 14/12/2026): המחיר מהקטלוג רק מחליט אם יש שינוי. לא מוצג ₪ בשום מקום (קופסה, התראה, PDF). מוצג רק מה השתנה: דגם, מדרגת רוחב/עומק/גובה, זכוכית, צבע, ננו, חיתוכים, מתלה מגבת.
- **הזזה פינתית (832, 881, 882)** (מאיר, 14/12/2026): גם שם הנקודה האדומה על קו הזכוכית הקבועה, לא על הדלת. הדלתות נוסעות מחוץ לקו הזה.
- **הטופס בטאבלט** (מאיר, 14/12/2026): הטאבלט עובד לרוחב. הסדר בכל מקלחון: מבט על והיטל אחד ליד השני, אחר כך הנקודה האדומה, ואחר כך החלקים A B C אחד ליד השני (A משמאל, כמו בהיטל).
- **המודד מזין כל נתון** (מאיר, 14/12/2026): אין ערכים ממולאים או מוצעים (בלי "אוטו׳", בלי X/Y מוכנים, בלי גובה בכותרת החלק). לכל חלק יש רוחב וגובה (`pv[i].h`) שהמודד מקליד. בשרטוטים בטופס מידה שלא הוקלדה מסומנת "?". "סיום" ו"שליחה ללקוח" נחסמים עד שממלאים רוחב חזית, עומק, גובה, X, Y, ורוחב וגובה של כל חלק; השדות החסרים נצבעים באדום. טיוטה ו"לא נסגר" נשמרים בלי הבדיקה.
- **מקלחונים מקופלים** (מאיר, 14/12/2026): כשהטופס נפתח כל מקלחון מקופל לשורה אחת (מספר, חדר, דגם, וכמה מידות חסרות / "כל המידות מולאו"), ובראש הטופס כתוב כמה מקלחונים יש למדוד. נגיעה בשורה פותחת את המקלחון. בלחיצה על סיום עם מידות חסרות, המקלחונים החסרים נפתחים.
- **סט מידות אחד** (מאיר, 14/12/2026): בטופס של המודד אין "רוחב חזית" ו"עומק" — X ו-Y של הנקודה האדומה הם המידות (בשמירה `bw = dx`, `d = dy`). מקלחון שעוד לא נמדד נפתח בלי שום מידה מההזמנה, ובשורה "מה החנות מכרה" אין מידות (רק דגם, זכוכית, פרזול, ננו).
- חתימה שכבר צוירה נשמרת גם כשהטופס מצטייר מחדש (למשל אחרי "סיום" עם מידות חסרות).
- **פחות מלל** (מאיר, 14/12/2026): המודד יודע את העבודה. התיבה האדומה נקראת "מידות כלליות" ויש בה רק X, Y ו-H (הגובה עבר לשם מהשורה העליונה; "X נמדד מ…" ירד — הכיוון נקבע לפי הדגם). הכותרות קוצרו ל"מבט על", "היטל", "חלקים"; ההסברים והמקרא (`PLAN_LEGEND`) נמחקו בכל המקומות. בהיטל בטופס מופיע H באדום, כמו X ו-Y במבט על.
- בתיבה האדומה: "X רוחב", "Y עומק", "H גובה". בשרטוטים בטופס הכתב גדול יותר, ו-X ו-Y מופיעים תמיד (עם "?" עד שמקלידים).
- **רוחבים וגבהים של החלקים** (מאיר, 14/12/2026):
  - בכל צלע המודד מקליד את כל הזכוכיות חוץ מאחת, לבחירתו (הקבוע או הדלת — מאיר, 15/12/2026). הזכוכית שנשארה ריקה מחושבת = X (חזית) או Y (צד) פחות מה שהוקלד, ועוד 30 מ"מ לכל דלת נגררת; השדה שלה נעול וירוק. כדי להחליף איזו מחושבת — מוחקים את אחת המוקלדות. אם מה שהוקלד גדול מהמידה הכללית, או שכל הזכוכיות הוקלדו והן לא מסתכמות ל-X/Y, הסיום נחסם. בשמירה הזכוכית המחושבת מסומנת `pv[i].wa`, ובפתיחה מחדש היא מחושבת שוב. אין חלוקה שווה.
  - הגובה של כל חלק מתמלא לבד מ-H אחרי שהמודד מקליד אותו (קבוע = H, דלת = H − 15), בירוק. המודד יכול לשנות חלק עם גובה שונה, ואז הגובה שלו נשאר גם אם H משתנה.
- **מידות חיתוך בהיטל** (מאיר, 15/12/2026), כמו ב-Manufacture Report של ה-Designer: רוחב החיתוך לאורך הקצה העליון שלו, גובה החיתוך לאורך הקצה הפנימי, מה שנשאר מהרוחב בתחתית, ומה שנשאר מהקצה החיצוני מעל החיתוך. ה-H של החלק עובר לצד השני.
- **שיפוע** (מאיר, 15/12/2026): שיפוע הוא בצד ימין או שמאל, אף פעם לא למעלה (קיר שאינו בפלס). בהיטל הקצה הצדדי של הזכוכית משופע בצד שנבחר, ולידו רק המספר (בלי המילה "שיפוע").
- זווית (clamp) תמיד על הזכוכית: זווית שהייתה נופלת בתוך חיתוך באותו צד עוברת מעל החיתוך (מאיר, 15/12/2026).
- מוט תמיכה מצויר רק במבט על, לא בהיטל (מאיר, 15/12/2026).
- סימוני הפרזול בהיטל חזרו למלבנים (ציר) ולריבועים (זווית) כמו קודם (מאיר, 15/12/2026: "תחזיר את הסימונים הקודמים ונפתור את זה פעם הבאה"). פתוח לפעם הבאה: סימוני פרזול כמו ב-Manufacture Report של ה-Designer.
- "בדיקת טווח פתיחת הדלת" הוסרה מהטופס, מדף הלקוח ומה-PDF (מאיר, 15/12/2026).
- "הלקוח סגר את ההזמנה? / אם לא נסגר: למה?" הוסרו מטופס המדידה (מאיר, 15/12/2026). השלב "נמדד ולא נסגר" נשאר בקוד, אבל המודד כבר לא שולח אליו מהטופס.
- **שיפוע כמו ב-Designer** (מאיר, 15/12/2026): הזכוכית נשארת מלבן; משולש קטן בפינה העליונה מסמן את צד השיפוע; למעלה כתוב הרוחב שהוקלד, ולמטה הרוחב פחות השיפוע (למשל 514 למעלה, 510 למטה). מחליף את הקצה המשופע מהגרסה הקודמת.
- המודד ברירת מחדל: בהזמנה חדשה (וגם בייבוא מהיומן) המודד הוא "אלי" כבר מההתחלה; המשרד יכול לכתוב מודד אחר במקרים הנדירים (מאיר, 21/12/2026).
- **שיפוע עם סימן** (מאיר, 21/12/2026, מחליף את הקודם): הרוחב שהוקלד הוא הרוחב למטה. +2 → למעלה רוחב + 2, משולש בפינה העליונה. −2 → למעלה רוחב − 2, משולש בפינה התחתונה. בשדה השיפוע מקלידים + או −.
- **מוט תמיכה** (מאיר, 21/12/2026): כל זכוכית קבועה מקבלת כברירת מחדל מוט תמיכה אלכסוני (45°). המודד יכול לשנות לישר (90°), לזכוכית, או "בלי מוט תמיכה" (`sb: none`).
- **ההיטל לפי הדף של מאיר** (21/12/2026, אחרי אישור):
  - מבט מבחוץ, כמו שעומדים מול המקלחון. מקלחון פינתי מצויר מקופל בפינה: הפינה הכי קרובה, כל צד נמשך ממנה אחורה (כמו ספר פתוח). חזיתי בלבד — שטוח.
  - ציר = ריבוע בקצה, על שתי הזכוכיות שהוא מחבר (על הדלת בלבד כשהיא תלויה על קיר). ציר הרמוניקה = שני עיגולים קטנים זה מעל זה, על שתי הכנפיים. בהרמוניקה רק לכנף שנפתחת (התלויה על כנף אחרת) יש ידיות — שני עיגולים; לכנף שעל הקיר אין.
  - זווית לקיר = חצי עיגול על הקצה; זווית זכוכית/זכוכית בפינה = עיגול קטן על כל זכוכית.
  - ידית כפתור = עיגול; ידית מוארכת = מוט עם עיגול בכל קצה; מתלה מגבת = קו עם עיגול בכל קצה.
  - מוט תמיכה מופיע גם בהיטל: קו קצר מהקצה העליון — אלכסוני (ברירת מחדל) או ישר.
- מוט תמיכה אלכסוני בהיטל נוטה לצד הקיר של הזכוכית, לא לאוויר (מאיר, 21/12/2026).
- בלי "צד שמאל" / "חזית" ובלי הסוגר מתחת להיטל (מאיר, 21/12/2026).
- **זוויות** (מאיר, 21/12/2026): ברירת מחדל זווית קיר/זכוכית 90° (חצי עיגול על הקצה). בטופס אפשר לשנות לכל זכוכית קבועה: "2 זוויות 180°", "עליונה 180°, תחתונה 90°", "עליונה 90°, תחתונה 180°", או "בלי זוויות" (`cl`: 180 / 180t / 180b / none, נשמר כ-`ct`). זווית 180° = אליפסה שלמה על הקצה, חצי על הזכוכית וחצי בחוץ.
- **מיקום מותאם לזוויות וצירים** (מאיר, 21/12/2026): ברירת מחדל — צירים 200 מלמעלה ו-200 מלמטה, זוויות 200 מלמעלה ו-215 מלמטה. בכפתור "שיפוע / חיתוך / מיקום" של כל זכוכית אפשר לרשום מרחק אחר לעליון (מלמעלה, `ft`) ולתחתון (מלמטה, `fb`). בהיטל: קו מקווקו מהסימן החוצה מהזכוכית ומשם עד הקצה העליון/התחתון, והמרחק כתוב ליד הקו מבחוץ (כמו שמאיר צייר, 21/12/2026); בדלת שתלויה על זכוכית — הקו בתוך הדלת. גם בטבלת החלקים ב-PDF.
- הרוחב של כל זכוכית כתוב מתחת לזכוכית, לא מעליה (מאיר, 21/12/2026). עם שיפוע — הרוחב העליון (רוחב + שיפוע) כתוב גם מעל.
- ברשימת המקלחונים בכרטיס אין מספור של רשימה (כבר כתוב "מקלחון 1"), והשם והשורה מופרדים כך שה-1 לא נדבק ל-MTI-746 (מאיר, 21/12/2026).
- טבלת החלקים ב-PDF (מאיר, 21/12/2026): בלי עמודת "צד", עמודות ברוחב קבוע, ובעמודת "פרזול" כל פריט בשורה משלו.
- **מקלחון שנוסף אחרי המדידה** (מאיר, 21/12/2026: "כל ההזמנה חוזרת למדידה"): כשהמשרד מוסיף מקלחון בעריכת הזמנה שכבר נמדדה, ההזמנה כולה חוזרת ל"תיאום מדידה" (נרשם בהיסטוריה). תאריך המדידה מתאפס, החתימה הקודמת נשמרת בצד (`signs`) והלקוח חותם שוב, והמקלחון החדש נחשב "מה שהחנות מכרה" (לא "נוסף במדידה"). `form.n` = כמה מקלחונים נמדדו; מקלחון מעבר לזה נפתח אצל המודד בלי מידות.
- תיקון: עריכת פרטי ההזמנה במשרד כבר לא מוחקת את מה שהמודד רשם (חלקים, נקודה אדומה, תמונות) — השורות של המשרד מתמזגות עם המקלחון השמור.
- זווית שנופלת בחיתוך שבתחתית: נשארת בגובה שלה (למשל 215 מלמטה) ועוברת לקצה הפנימי של החיתוך, כמו ב-Designer (מאיר, 21/12/2026). חיתוך גבוה יותר (עם מרחק מלמטה) — הזווית עוברת מעליו.
- **גובה ידית מותאם** (מאיר, 21/12/2026): סטנדרט 945 מתחתית הדלת. בכפתור "שיפוע / חיתוך / מיקום" של דלת (גם נגררת) אפשר לרשום גובה אחר מלמטה (`hh`). בהיטל: קו מקווקו מהידית עד תחתית הדלת והגובה לידו; גם בטבלת החלקים.
- **הלקוח עוד לא בחר זכוכית / פרזול** (מאיר, 28/12/2026):
  - בטופס המודד, ב"סוג זכוכית" וב"צבע פרזול": בחירה רגילה, "הלקוח מתלבט…" (נפתחים "מתלבט בין" / "לבין" / "או") או "הלקוח עוד לא החליט". נשמר כ-`glass: ''` + `glassOpen: { opts: [...] }` (וכך `finishOpen`).
  - עם בחירה פתוחה המודד מסיים בלי חתימה ("סיום המדידה (הבחירות עוברות למשרד)"), וההזמנה עוברת ל"ממתין לחתימת הלקוח".
  - במשרד: תג "חסרה בחירה של הלקוח", תיבה "לסגור עם הלקוח" בכרטיס, ורשימה בראש הלוח. סוגרים ב"עריכת פרטי ההזמנה" (בחירה בשדה מנקה את הפתוח). כל עוד משהו פתוח אי אפשר להעביר שלב ("הלקוח אישר" / "הזכוכית הוזמנה").
  - אחרי שהכול נסגר: כפתור "שליחה ללקוח לאישור ב-WhatsApp" בכרטיס — הלקוח מאשר את כל ההזמנה בקישור, וההזמנה עוברת לבד ל"הזמנת זכוכית".
  - בחירה פתוחה לא נחשבת "שינוי מההזמנה".

## The measurer measures the floor; a bottom cut is added to the glass (Meir, 28/12/2026)
- Example: a shower of 80/80 over a toilet. The floor is 60, the glass is 80: 20 is a cut over the toilet.
- The measurer types X/Y and the glass widths as he measures them on the floor. A cut at the bottom (no distance from the bottom)
  is added by the program: glass width = floor width + cut width. Showers saved by the new form carry `fl: 1`; older showers
  keep their typed width as the whole glass, and the form converts them (width − cut) when it opens them.
- Top view: the floor part of the glass solid, the part over the cut dashed with "+cut"; the red label reads "X 600 +200".
- Elevation: the glass at its full width; under the cut, the floor width.
- The catalogue price is checked on the glass size (floor + cut).
- Toilet / sink drawn in the top view: to be decided later.

## Slope on the tablet (Meir, 28/12/2026)
- One field, typed with its sign (2 or -2). It is a number field, so the tablet opens its number pad with the minus key.

## Autosave of the measuring form (Meir, 28/12/2026)
- Nothing typed may be lost to no signal, a dead battery or a refresh.
- Every change is kept on the tablet itself (IndexedDB, photos and sketches included) within a second, and at once when the
  tablet sleeps or the page is left. The top bar shows "נשמר בטאבלט HH:MM · נשמר בענן HH:MM".
- While the order waits for measuring (wMeasure), it is also saved to the cloud as a draft 30 seconds after a change, when
  there is a connection; without one it says "אין חיבור: נשמר בטאבלט בלבד" and tries again. A finished form is never turned
  back into a draft.
- Opening the form brings back the tablet copy when it is newer than the cloud ("הוחזרו השינויים שנשמרו בטאבלט").
- A refresh with the form open reopens it by itself. Closing the form loses nothing (no "discard" question any more).
- Finishing the measurement (signed / sent / open choices) deletes the tablet copy.

## Removing a shower (Meir, 28/12/2026)
- Measuring form: removing a shower used to re-read the old screen into the shortened list, so the removed shower's details
  landed on the next one ("the first never goes away", "removing the 4th removes the 2nd"). Fixed: after a removal the form is
  redrawn without reading the screen back.
- Each shower keeps its place in the order (form: x.oi; office form: data-oi on the row), so what the store sold and the
  measurement stay with the right shower. A shower removed in measuring is listed in the change note ("מקלחון 2 (חדר) ירד");
  removed in the office edit, it leaves the store-sold list and the measured count (form.n) with it.

## A notch higher up the edge (Meir, 28/12/2026)
- A cut with a distance from the bottom (e.g. into a soap niche, 200 wide × 80 high, 1200 from the bottom) is drawn in the
  elevation as a notch in the edge, like the bottom cut: its width above it, its height beside its inner edge, its distance
  from the bottom along the edge under it. It does not change the glass width (only a bottom cut is added to the floor).
- Converting freehand sketches (trial, 28/12/2026): Meir's sketches read well; "two small circles" is always a harmonica
  hinge, also a door hung on a fixed glass with harmonica hinges (opens 180° out, or in when mounted the other way). There is
  no catalog model for that yet; Meir may add one.
- At a corner, a fixed glass gets glass-to-glass clamps only when the glass across the corner is fixed too; a door closing on
  it at the corner is not joined to it, so there are no clamps there (from Meir's sketches, 28/12/2026).

## Door hinges on the other edge, and the corner support bar (Meir, 28/12/2026)
- A door can be hung on the other edge than its model shows ("צד הצירים: הפוך", pv.hf = '1'; for a sliding door "כיוון הגרירה").
  Example: MTI-743 with the front door hung at the corner on the side glass A (no new model; Meir may add one).
- New support bar "מוט תמיכה מאונך מהפינה לקיר הנגדי" (sb = 'c90'): from the glass's corner straight across to the opposite wall,
  along the other side's glass line, over its door. Top view: a dashed bar just inside that glass line. Elevation: a bar along
  the top of the other side, from the corner to the wall, with a fixing circle at each end — as Meir draws it.

## Parked: turning the measurer's freehand sketch into the measured shower (Meir, 28/12/2026)
- Idea: the measurer draws freely (the existing "שרטוט ידני" pad) and writes the numbers; AI reads it and fills the form, and the
  precise top view and elevation come out of it; the measurer checks before finishing.
- Trial on 6 of Meir's sketches: structure, doors, handles, hinges, cuts, slopes and clamps read right; misses were a symbol the
  system lacks (harmonica hinge on a fixed glass), one unclear digit, and one width not written.
- To do it in the field it needs a small server (Firebase function, Blaze plan) and an Anthropic API key; through the chat alone
  the measurer would not learn of a missing size on site.
- Open with it: a door hinge type "רגיל / הרמוניקה (180°)"; a model for the door on the side glass at the corner (now MTI-743
  with "צד הצירים: הפוך"). Meir: "הרעיון טוב, נחזור לזה".

## A customer changes something after the measurement (Meir, 28/12/2026)
- The measurer's screen has "מדידות אחרונות": every measured order whose shower is not installed yet (wNotClosed … wInstall),
  newest first.
- Before the glass is ordered (wNotClosed, wApprove, wGlass): "תיקון המדידה" opens the form in correction mode (no signature, one
  button "שמירת התיקון"). Saving lists what changed (measDiff: model, X/Y/H, glass, finish, nano, each glass's details, sketch,
  notes) in o.measChg, moves the old signature into signs, clears the link, and sends the order back to "ממתין לחתימת הלקוח"; the
  office sends it for approval by WhatsApp. Card: "שונה אחרי המדידה" with the lines and "ראיתי"; chip; list on top of the board.
- After the glass is ordered (wHw onwards): the form is locked to the measurer; "הלקוח מבקש שינוי" sends a note (o.chgReqs)
  that shows red on the card and on top of the board until the office presses "טופל". The office can still open the form; its
  correction is listed the same way and the order stays in its stage.

## What stands around the shower, in the top view (28/12/2026)
- s.fx: [{ t: toilet | sink | bath | rain, wall: l | r | b, depth, dist (from the glass; empty = not measured), w }].
- The depth of the toilet and the sink matters most: it decides how wide the fixed glass must be so the door opens past them
  without hitting them. Their distance from the glass is sometimes measured too (to be taught later).
- Drawn under the glass: the side walls go on past the glass; a toilet as cistern + bowl, a sink as a top with a basin, a bath as a
  rounded tub, a rain head as a round head with nozzles inside the shower. Each with its depth and whether its distance was
  measured. A door whose swing reaches one is flagged in red under the drawing (with "estimated place" when the distance is not
  measured). Not yet in the measurer's form.

## The hand sketch in the measuring form (28/12/2026)
- Right under the shower's details (room, model, finish, glass, nano), before the drawings and the sizes.
- Big, on squared paper (canvas 1600×1000, the form as wide as the Galaxy Tab S9 in landscape); the squares are not saved in the
  picture. Tools: pen, eraser (rubs out what it passes over, also an earlier saved sketch), undo, clear.
- "הערות למקלחון" right under the sketch, then "המרה": for now it marks the shower's sketch as waiting to be converted
  (s.conv = { status: 'pending', at }) and saves; the office sees "שרטוט ממתין להמרה" on the card and a list on top of the board.
  The mark goes when the measurement is finished in full. The conversion itself is plugged in later (server + key).
- Fixed: a sketch reopened in the form could be dropped by a save made before its picture had loaded.

## Converting the hand sketch: server and key (28/12/2026)
- tools/apps-script/Code.gs: a Google Apps Script web app (no Firebase Blaze, no command line). It holds ANTHROPIC_API_KEY in its
  Script Properties, checks the caller's Firebase sign-in and that their users/{email} role is admin / office / measurer (read
  with their own token), and passes the request to the Anthropic Messages API (model from the MODEL property, default
  claude-opus-5-5). Deployed as Web app, execute as me, access: anyone.
- shower-ai.js (in the site): the legend (from claude/showers/sketch-legend.md), the catalog models, and the answer's shape
  (tool fill_shower). "המרה" sends the sketch (JPEG) and what is already known; the answer fills the shower's fields (model, X/Y/H,
  each glass, fixtures), and "מה זוהה" + yellow "לבדוק ולהשלים" show under the button. The measurer checks, answers, finishes.
- Until the URL is set (var URL in shower-ai.js), "המרה" only marks the sketch as waiting for the office.

## Harmonica split, and lettering of a converted sketch (Meir, 28/12/2026)
- A harmonica door (two leaves: hinges to the wall or glass, harmonica hinges between them) is always split half and half. Its leaves are never typed; they share what is left of the side once every other glass on that side is typed (an odd millimetre goes to the second leaf).
- Conversion: the glasses are lettered left to right as drawn in the elevation, also in a mirrored model, and each answer names its kind (S/D/L). If the answer was lettered as the catalog list (the kinds come out reversed), it is read backwards. On 28/12 a mirrored 744 put the side glass's cut on the harmonica door because of this.

## Changing the model keeps each glass's details (Meir, 28/12/2026)
- Choosing another model after measuring or converting (the customer changed his mind, e.g. harmonica → MTI-743 mirrored) keeps what was typed for every glass of the same kind on the same side (first matched to first): cut, slope, clamps, bar, handle, sizes. Switching only the mirror keeps every glass's details with it on the other side, slope and cut directions flipped. Before this, a new model cleared the panels (and the old screen could leak into the new ones).

## A cut over a step: up to three slopes (Meir, 28/12/2026)
- A bottom cut over a stage (a concealed cistern, a step) can have any of three slopes, none, one, two or all three, each written in its own place on the sketch:
  - the stage's front face (pv cs): written beside the cut's upright edge; + the glass beside the stage is wider at the stage's top than on the floor (a dashed width at the stage's top, 675 against 680 on the floor, is the same thing: −5);
  - the stage's top (pv cn): written on the cut's top line; + the stage is higher at the wall;
  - the wall above the stage (pv sl, as before): written at the top corner on the wall side, measured from the stage's top.
- The cut's width (the stage's depth) is measured at the stage's top. The glass width = floor + cut + the front-face slope; the top width adds the wall slope.
- The elevation draws the stage's slopes larger than they are, with the signed number beside each; the form has two more fields by the cut; the printed parts table and the change notes name them.

## Photos on the tablet (Meir, 30/12/2026)
- Two buttons: "צילום" (the camera) and "הוספה מהגלריה" (several at once). With capture on the input the tablet opened only the camera.
- A photo taken from the form is also kept on the tablet as the camera took it: it is downloaded (a page cannot write to the gallery), so it lands in Downloads, which the gallery shows as an album. Named "MTI <customer> <room> <date-time>.jpg". Chrome may ask once to allow several downloads from the site.

## Installer notes (Meir, 30/12/2026)
- The shower's notes field is "הערות למתקין": a note for the installer only. It never changes the measurement, the sketch conversion, the top view or the elevation; it is no longer sent with a sketch to be converted. Printed and shown as "הערות למתקין".

## The pad on request, and the wall slope required (Meir, 30/12/2026)
- The squared sketch pad no longer opens by itself: a "✏️ שרטוט ידני" button opens it. A shower that already has a sketch or a conversion shows it open. The installer notes stay in view either way.
- Every glass with an edge against a wall must have its wall's slope before the measurement is finished (0 when the wall is level). The field sits in the glass's row, not under the extra options; its direction is the wall's side (asked only when both edges are against a wall). A correction after measuring asks for it too.
- One button, "✏️ שרטוט ידני", opens and closes the pad (Meir, 30/12/2026: no separate close button): closing and keeps what was drawn (the button then reads "✏️ שרטוט ידני (יש שרטוט)"); the drawing is saved with the form even while the pad is closed.

## Glass thickness per shower (Meir, 30/12/2026)
- The thickness is a field of each shower (s.thick), next to the glass type, in the measuring form and in the office's order rows; the order-wide field is gone. An order from before gives its one thickness (o.thick) to each shower when opened. o.thick is kept as the first shower's, for older screens.
- The printed form shows it per shower; the customer's page, the card line and the change notes too; the catalog price comparison uses each shower's own thickness.

## The bathroom in the top view (Meir, 30/12/2026)
- The measurer may draw the rest of the bathroom under the glass line: toilet (a half oval with its cistern on the wall), bathroom cabinet with its basin (one item: a rectangle with an oval), bath (a long rectangle with an oval and the drain dot), the room's entrance door (an opening with a quarter circle: which side its hinge is, in or out), and the rain head inside the shower (a circle with rays, as on Meir's legend).
- The conversion reads each one with its wall (left / right / the wall facing the shower) and where along it, as drawn.
- The top view draws them as small plain symbols, no words, smaller than life unless measured, the walls going on past the glass and closing the room, so the shower stays the drawing. A measured depth is drawn to scale with its number only (it decides whether the shower door opens past it); a door that would reach one is warned about.

## Doors closed in the top view, with how they open; the rain head's arm (Meir, 30/12/2026)
- A hinged door is drawn closed on its glass line, with the measurer's mark of how it opens: an arc across the line with its arrow out (o90), in (i90) or both (b90, the default: Meir 30/12/2026), or a half circle outside (o180) or inside (i180) coming back to the line. No open leaf, no swing arc. A door that opens outwards still warns when it would reach a toilet, cabinet or bath.
- The form has "כיוון פתיחה" for every hinged door (not harmonica); the printed form and change notes say it in words; the conversion reads the mark.
- The rain head is a sun with its arm, a line straight to the wall it comes out of (fx arm: l / r / b; not said: the nearest wall).

## Two numbers by every toilet and cabinet (Meir, 30/12/2026)
- The measurer always writes them so: the number in the gap between the glass and the item, by the wall, is its distance from the shower (dist); the number past its far end is its depth (how far it stands out from the wall). The conversion reads them by their place; the top view puts them back in the same places.
- In a corner shower an item may stand on the back wall past the glass side: fx wall 'bl' (past a left glass side) or 'br' (past a right one), its distance measured from that glass along the back wall; the room is drawn wide enough to hold it.

## A single glass held on one wall (Meir, 30/12/2026)
- MTI-720 (and 719 WALK-IN, 761 bath screen) is one fixed glass held on ONE wall, its other end free: clamps on the wall edge only, the support bar leaning to that wall, the red dot at the free end. As written it is held on the left wall; "הפוך" holds it on the right. The top view leaves the free side open (no wall there).

## Special model: the hand sketch only (Meir, 30/12/2026)
- The model list ends with "דגם מיוחד, לפי שרטוט ידני" (tpl 'special'). Chosen, there is no other data: no glass / finish / thickness / nano fields, no mirror, no X/Y/H, no panels, no top view or elevation, no conversion. The sketch pad opens by itself; everything is written on it.
- Instead, a checklist of what the form would have asked (height, widths, wall slopes, hinges / clamps / bars, door opening and handles, cuts, glass type / thickness / nano, finish, toilet / cabinet distances and depths). The measurement cannot be finished until the sketch is drawn and every line is ticked (s.chk). The printed form says everything is on the sketch and prints the sketch.

## A cut with one size missing (Meir, 30/12/2026)
- A cut with only its width or only its height is still drawn (the missing size at a guess, labelled "?"), so it is seen as a cut that needs its size; the glass width already reaches over a bottom cut whose width is known. Finishing the measurement asks for the missing size.
- Conversion: a number along a notch's upright edge is its height, even written turned along the line; only the unsure digit is asked about.
