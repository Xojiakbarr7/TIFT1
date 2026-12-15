'use strict';
// Local demonstration application. For production, harden and deploy behind HTTPS.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const QRCode=require('qrcode');
const PORT=Number(process.env.PORT||3000), HOST=process.env.HOST||'0.0.0.0', root=__dirname;
const dbPath=process.env.DB_PATH?path.resolve(process.env.DB_PATH):path.join(root,'tift.sqlite');
const uploadsDir=process.env.UPLOADS_DIR?path.resolve(process.env.UPLOADS_DIR):path.join(root,'uploads');
fs.mkdirSync(path.dirname(dbPath),{recursive:true});
fs.mkdirSync(uploadsDir,{recursive:true});
const db=new DatabaseSync(dbPath);db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, role TEXT NOT NULL, org INTEGER, salt TEXT NOT NULL, hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS account_photos(
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  photo BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS students(id TEXT PRIMARY KEY, name TEXT NOT NULL, dept TEXT NOT NULL, course INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY AUTOINCREMENT, student TEXT NOT NULL REFERENCES students(id), org INTEGER NOT NULL, status TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY AUTOINCREMENT, student TEXT NOT NULL REFERENCES students(id), org INTEGER NOT NULL, text TEXT NOT NULL, date TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY AUTOINCREMENT, student TEXT NOT NULL REFERENCES students(id), org INTEGER NOT NULL, date TEXT NOT NULL, text TEXT NOT NULL, filename TEXT NOT NULL, file TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY AUTOINCREMENT, student TEXT NOT NULL REFERENCES students(id), org INTEGER NOT NULL, grade INTEGER NOT NULL, text TEXT NOT NULL, report_id INTEGER REFERENCES reports(id));`);
if(!db.prepare('PRAGMA table_info(reviews)').all().some(column=>column.name==='report_id'))db.exec('ALTER TABLE reviews ADD COLUMN report_id INTEGER REFERENCES reports(id)');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS one_review_per_report ON reviews(report_id) WHERE report_id IS NOT NULL');
// v2: super admin, teachers (amaliyot rahbarlari), name-based student logins, forced first password change, final evaluation.
const columns=t=>db.prepare(`PRAGMA table_info(${t})`).all().map(c=>c.name);
if(!columns('accounts').includes('name'))db.exec('ALTER TABLE accounts ADD COLUMN name TEXT');
if(!columns('accounts').includes('login'))db.exec('ALTER TABLE accounts ADD COLUMN login TEXT');
if(!columns('accounts').includes('must_change'))db.exec('ALTER TABLE accounts ADD COLUMN must_change INTEGER NOT NULL DEFAULT 0');
if(!columns('students').includes('teacher'))db.exec('ALTER TABLE students ADD COLUMN teacher TEXT');
// v3: free-form imported columns (extra JSON), per-student practice period override, global settings (default practice period).
for(const c of ['extra','p_start','p_end'])if(!columns('students').includes(c))db.exec(`ALTER TABLE students ADD COLUMN ${c} TEXT`);
db.exec('CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)');
if(!columns('tasks').includes('status'))db.exec("ALTER TABLE tasks ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'");
if(!columns('reports').includes('task_id'))db.exec('ALTER TABLE reports ADD COLUMN task_id INTEGER REFERENCES tasks(id)');
if(!columns('reviews').includes('status'))db.exec("ALTER TABLE reviews ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'");
db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS accounts_login ON accounts(login COLLATE NOCASE) WHERE login IS NOT NULL;
CREATE TABLE IF NOT EXISTS teachers(id TEXT PRIMARY KEY, name TEXT NOT NULL, dept TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS organizations(id INTEGER PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS finals(id INTEGER PRIMARY KEY AUTOINCREMENT, student TEXT NOT NULL REFERENCES students(id), org INTEGER NOT NULL, c1 INTEGER NOT NULL, c2 INTEGER NOT NULL, c3 INTEGER NOT NULL, c4 INTEGER NOT NULL, c5 INTEGER NOT NULL, score INTEGER NOT NULL, grade INTEGER NOT NULL, text TEXT NOT NULL DEFAULT '', updated TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(student,org));
CREATE TABLE IF NOT EXISTS attendance(id INTEGER PRIMARY KEY AUTOINCREMENT, student TEXT NOT NULL REFERENCES students(id), org INTEGER NOT NULL, date TEXT NOT NULL, status TEXT NOT NULL, check_in TEXT NOT NULL DEFAULT '', check_out TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL DEFAULT '', updated TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(student,org,date));`);
const depts=['Axborot texnologiyalari','Iqtisodiyot','Buxgalteriya hisobi va audit','Menejment','Moliya','Xorijiy tillar','Pedagogika','Psixologiya','Huquq','Matematika'];
const orgs=['Raqamli texnologiyalar markazi','Taraqqiyot banki','Innovatsiya konsalting','Yoshlar ta’lim markazi','Baraka hisob markazi','Kelajak IT kompaniyasi','Shahar xizmatlari markazi','Ziyo o‘quv markazi','Biznes rivoj markazi','Huquqiy maslahat markazi'];
const first=['Aziza','Jasur','Madina','Sardor','Dilnoza','Bekzod','Sevara','Azizbek','Malika','Jamshid','Nilufar','Shahzod','Zarina','Diyor','Mohira','Otabek','Lola','Farrux','Zilola','Akmal'],last=['Karimova','Abdullayev','Rasulova','Xolmatov','Usmonova','Ergashev','Ismoilova','Tursunov','Aliyeva','Saidov','Rahimova','Sobirov','Qodirova','Yusupov','To‘xtayeva','Nosirov','Akramova','Hamroyev','Azimova','Jalilov'],pad=n=>String(n).padStart(3,'0');
if(!db.prepare('SELECT count(*) AS n FROM accounts').get().n){db.exec('BEGIN');try{const add=db.prepare('INSERT INTO accounts(id,role,org,salt,hash,must_change) VALUES (?,?,?,?,?,?)');function account(id,role,org,mc=0){const salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync('123456',salt,64).toString('hex');add.run(id,role,org,salt,hash,mc)}account('UNI-001','uni',null);for(let i=0;i<10;i++)account('TAS-'+pad(i+1),'org',i,0);const addStudent=db.prepare('INSERT INTO students(id,name,dept,course) VALUES (?,?,?,?)');for(let i=0;i<100;i++){let id='TAL-'+pad(i+1);addStudent.run(id,first[i%20]+' '+last[(i*7)%20],depts[i%10],i%3+2);account(id,'report',null,0)}db.prepare('INSERT INTO requests(student,org,status) VALUES (?,?,?)').run('TAL-001',0,'accepted');db.prepare('INSERT INTO requests(student,org,status) VALUES (?,?,?)').run('TAL-002',0,'pending');db.prepare('INSERT INTO requests(student,org,status) VALUES (?,?,?)').run('TAL-003',1,'pending');db.prepare('INSERT INTO tasks(student,org,text,date) VALUES (?,?,?,?)').run('TAL-001',0,'Tashkilot faoliyati bilan tanishing va kunlik hisobot yozing.','2026-11-15');db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}
db.exec('BEGIN IMMEDIATE');try{const studentsByDept=new Map(depts.map(dept=>[dept,0]));for(const student of db.prepare('SELECT id,dept FROM students').all())if(studentsByDept.has(student.dept))studentsByDept.set(student.dept,studentsByDept.get(student.dept)+1);if([...studentsByDept.values()].some(count=>count<10)){let nextStudentNumber=Math.max(0,...db.prepare("SELECT id FROM students WHERE id GLOB 'TAL-[0-9]*'").all().map(row=>/^TAL-(\d+)$/.exec(row.id)).filter(Boolean).map(match=>Number(match[1])))+1;const addStudent=db.prepare('INSERT INTO students(id,name,dept,course) VALUES (?,?,?,?)'),addAccount=db.prepare("INSERT INTO accounts(id,role,org,salt,hash,must_change) VALUES (?,'report',null,?,?,0)");for(const dept of depts){while(studentsByDept.get(dept)<10){const n=nextStudentNumber++,id='TAL-'+pad(n),salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync('123456',salt,64).toString('hex');addStudent.run(id,first[(n-1)%first.length]+' '+last[((n-1)*7)%last.length],dept,(n-1)%3+2);addAccount.run(id,salt,hash);studentsByDept.set(dept,studentsByDept.get(dept)+1)}}}db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
const DEFAULT_STUDENT_PASSWORD='123456';
function makeHash(pw){const salt=crypto.randomBytes(16).toString('hex');return {salt,hash:crypto.scryptSync(pw,salt,64).toString('hex')}}
function checkHash(pw,acc){return acc&&crypto.timingSafeEqual(Buffer.from(acc.hash,'hex'),crypto.scryptSync(pw,acc.salt,64))}
function tempPassword(){return crypto.randomBytes(9).toString('base64url')}
function nextNumber(table,prefix){return Math.max(0,...db.prepare(`SELECT id FROM ${table} WHERE id GLOB '${prefix}-[0-9]*'`).all().map(row=>new RegExp('^'+prefix+'-(\\d+)$').exec(row.id)).filter(Boolean).map(m=>Number(m[1])))+1}
// "Tillaboyev Xojiakbar Rustamovich" -> "Tillaboyev.Xojiakbar"; apostrophes and other symbols are dropped so the login is easy to type.
const CYR={а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'j',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'x',ц:'ts',ч:'ch',ш:'sh',щ:'sh',ъ:'',ы:'i',ь:'',э:'e',ю:'yu',я:'ya',ў:'o',қ:'q',ғ:'g',ҳ:'h'};
const latin=s=>[...s].map(ch=>{const l=ch.toLowerCase(),t=CYR[l];return t===undefined?ch:ch===l?t:t.charAt(0).toUpperCase()+t.slice(1)}).join('');
function loginBase(name){const parts=latin(String(name).normalize('NFC')).replace(/[‘’ʻʼ`´'"]/g,'').split(/\s+/).map(p=>p.replace(/[^\p{L}\p{N}-]/gu,'')).filter(Boolean).slice(0,2).map(p=>p[0].toUpperCase()+p.slice(1).toLowerCase());return parts.join('.')||'Talaba'}
function uniqueLogin(name){const base=loginBase(name),taken=db.prepare('SELECT id FROM accounts WHERE login=? COLLATE NOCASE');let login=base,n=2;while(taken.get(login))login=base+n++;return login}
const finalGrade=s=>s>=86?5:s>=71?4:s>=55?3:2;
db.exec('BEGIN IMMEDIATE');try{
  if(!db.prepare('SELECT count(*) AS n FROM organizations').get().n){const addOrg=db.prepare('INSERT INTO organizations(id,name,code) VALUES (?,?,?)');orgs.forEach((name,i)=>addOrg.run(i,name,'TAS-'+pad(i+1)))}
  const envAdminPw=process.env.ADMIN_PASSWORD?String(process.env.ADMIN_PASSWORD):'';
  const adm=db.prepare("SELECT * FROM accounts WHERE id='ADM-001'").get();
  if(!adm){
    const pw=envAdminPw||DEFAULT_STUDENT_PASSWORD,{salt,hash}=makeHash(pw);
    db.prepare("INSERT INTO accounts(id,role,org,salt,hash,name,must_change) VALUES ('ADM-001','admin',NULL,?,?, 'Bosh administrator',0)").run(salt,hash);
  }else if(envAdminPw){
    const {salt,hash}=makeHash(envAdminPw);
    db.prepare("UPDATE accounts SET salt=?,hash=?,must_change=0 WHERE id='ADM-001'").run(salt,hash);
  }
  db.prepare('UPDATE accounts SET must_change=0 WHERE must_change=1').run();
  db.prepare("UPDATE accounts SET name='Universitet xodimi' WHERE id='UNI-001' AND name IS NULL").run();
  if(!db.prepare('SELECT count(*) AS n FROM teachers').get().n){const tf=['Alisher','Gulnora','Rustam','Feruza','Bahodir','Nodira','Ulug‘bek','Dilfuza','Sherzod','Kamola'],tl=['Nazarov','Mirzayeva','Qosimov','Haydarova','Sultonov','Ahmedova','Rahmonov','Yo‘ldosheva','Komilov','Ergasheva'],add=db.prepare('INSERT INTO teachers(id,name,dept) VALUES (?,?,?)');depts.forEach((d,i)=>add.run('OQT-'+pad(i+1),tl[i]+' '+tf[i],d));db.prepare("UPDATE students SET teacher='OQT-001' WHERE id='TAL-001' AND teacher IS NULL").run()}
  // v4: «Universitet xodimi» roli olib tashlandi — boshqaruv super administratorda; o‘qituvchilar o‘z talabalarini kuzatadi.
  db.prepare("DELETE FROM sessions WHERE account_id IN (SELECT id FROM accounts WHERE role='uni')").run();db.prepare("DELETE FROM accounts WHERE role='uni'").run();
  {const {salt,hash}=makeHash(DEFAULT_STUDENT_PASSWORD),addT=db.prepare("INSERT INTO accounts(id,role,org,salt,hash,name,login,must_change) VALUES (?,'teacher',NULL,?,?,?,?,0)");for(const x of db.prepare('SELECT t.id,t.name FROM teachers t LEFT JOIN accounts a ON a.id=t.id WHERE a.id IS NULL ORDER BY t.id').all())addT.run(x.id,salt,hash,x.name,uniqueLogin(x.name))}
  const setLogin=db.prepare('UPDATE accounts SET login=? WHERE id=?');for(const s of db.prepare("SELECT s.id,s.name FROM students s JOIN accounts a ON a.id=s.id WHERE a.login IS NULL ORDER BY s.id").all())setLogin.run(uniqueLogin(s.name),s.id);
  db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES ('verify_secret',?)").run(crypto.randomBytes(32).toString('hex'));
  db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}

function installDemoProfilePhotos(){
  const marker='demo_profile_photos_v1';
  const archive=path.join(root,'demo-profile-photos.json.gz');
  if(setting(marker)||!fs.existsSync(archive))return;

  const {gunzipSync}=require('node:zlib');
  const portraits=JSON.parse(gunzipSync(fs.readFileSync(archive)).toString('utf8'));
  const getProfile=db.prepare(`SELECT a.role,
    CASE a.role WHEN 'report' THEN s.name WHEN 'teacher' THEN t.name ELSE a.name END AS name
    FROM accounts a LEFT JOIN students s ON s.id=a.id LEFT JOIN teachers t ON t.id=a.id
    WHERE a.id=?`);
  const insert=db.prepare('INSERT OR IGNORE INTO account_photos(account_id,version,photo) VALUES (?,?,?)');
  tx(()=>{
    if(setting(marker))return;
    for(const {id,role,name,jpeg} of portraits){
      const profile=getProfile.get(id);
      if(profile?.role!==role||profile.name!==name)continue;
      const photo=Buffer.from(jpeg,'base64');
      insert.run(id,crypto.createHash('sha256').update(photo).digest('hex').slice(0,24),photo);
    }
    db.prepare("INSERT INTO settings(key,value) VALUES (?,'1')").run(marker);
  });
}

function uploadPath(name){
  const clean=path.basename(String(name||''));
  if(!clean)return null;
  const resolved=path.resolve(uploadsDir,clean);
  return resolved.startsWith(uploadsDir+path.sep)?resolved:null;
}
const BLOCKED_UPLOAD_MIME=/^(text\/html|application\/xhtml\+xml|image\/svg\+xml|text\/javascript|application\/javascript|application\/x-javascript|text\/ecmascript|application\/ecmascript|text\/xml|application\/xml)$/i;
function storeReportFile(dataUrl){
  if(!dataUrl)return '';
  const m=/^data:([\w.+/-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if(!m)bad('Fayl noto‘g‘ri.');
  const mime=m[1].toLowerCase(),buf=Buffer.from(m[2],'base64');
  if(BLOCKED_UPLOAD_MIME.test(mime))bad('Xavfsizlik sababli HTML, SVG, XML yoki skript fayllarni yuklash taqiqlanadi.');
  if(!buf.length)bad('Bo‘sh faylni yuklab bo‘lmaydi.');
  if(buf.length>1024*1024)bad('Fayl 1 MB dan katta bo‘lmasin.');
  const fname=`${Date.now()}-${crypto.randomBytes(8).toString('hex')}.bin`;
  const target=uploadPath(fname);
  if(!target)bad('Fayl yo‘li noto‘g‘ri.');
  fs.writeFileSync(target,buf);
  return `file:${fname}|${mime}`;
}
function readReportFile(stored){
  if(!stored)return '';
  if(!stored.startsWith('file:'))return stored;
  const [fname,mime='application/octet-stream']=stored.slice(5).split('|');
  const target=uploadPath(fname);
  if(!target||!fs.existsSync(target))return '';
  return `data:${mime};base64,${fs.readFileSync(target).toString('base64')}`;
}
function deleteReportFiles(rows){
  for(const r of rows){
    if(r?.file&&String(r.file).startsWith('file:')){
      const [fname]=String(r.file).slice(5).split('|');
      const target=uploadPath(fname);
      if(target)try{fs.unlinkSync(target)}catch{}
    }
  }
}

function output(res,status,obj,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(obj))}
function read(req){return new Promise((resolve,reject)=>{let body='',over=false;req.on('data',c=>{body+=c;if(body.length>1600000)over=true});req.on('end',()=>{try{if(over)throw Error('Fayl juda katta');resolve(JSON.parse(body||'{}'))}catch(e){reject(e)}});req.on('error',reject)})}
const SESSION_ROLES=['admin','teacher','org','report'];
function reqRole(req){let r=req.headers['x-tift-role'];if(!r){try{r=new URL(req.url,'http://localhost').searchParams.get('role')}catch{}}return SESSION_ROLES.includes(r)?r:null}
function sessionToken(req){const role=reqRole(req),c=req.headers.cookie||'';const m=(role&&c.match(new RegExp('(?:^|;\\s*)tift_'+role+'=([a-f0-9]+)')))||(!role&&c.match(/(?:^|;\s*)tift_(?:admin|teacher|org|report)=([a-f0-9]+)/))||c.match(/(?:^|;\s*)tift_session=([a-f0-9]+)/);return m?m[1]:null}
function allSessionTokens(req){
  const c=req.headers.cookie||'',out=[];
  for(const role of SESSION_ROLES){const m=c.match(new RegExp('(?:^|;\\s*)tift_'+role+'=([a-f0-9]+)'));if(m)out.push({role,raw:m[1]})}
  return out;
}
function account(req){const raw=sessionToken(req);if(!raw)return null;let token=crypto.createHash('sha256').update(raw).digest('hex');const acc=db.prepare('SELECT accounts.* FROM sessions JOIN accounts ON accounts.id=sessions.account_id WHERE sessions.token=? AND sessions.expires>?').get(token,Date.now()),want=reqRole(req);return acc&&(!want||acc.role===want)?acc:null}
function restoreAccount(req){
  const want=reqRole(req);
  if(want)return account(req);
  const now=Date.now(),candidates=[];
  for(const {role,raw} of allSessionTokens(req)){
    const token=crypto.createHash('sha256').update(raw).digest('hex');
    const acc=db.prepare('SELECT accounts.*, sessions.expires AS _exp FROM sessions JOIN accounts ON accounts.id=sessions.account_id WHERE sessions.token=? AND sessions.expires>?').get(token,now);
    if(acc&&acc.role===role)candidates.push(acc);
  }
  candidates.sort((a,b)=>b._exp-a._exp);
  return candidates[0]||null;
}
function accepted(id,org){return !!db.prepare("SELECT id FROM requests WHERE student=? AND org=? AND status='accepted'").get(id,org)}
// Report file contents are not part of the snapshot (it is polled often); they are fetched on demand via /api/file.
const REPORT_COLS="SELECT id,student,org,date,text,filename,(file<>'') AS has_file,task_id FROM reports";
const isStaff=a=>a&&(a.role==='uni'||a.role==='admin');
const setting=k=>db.prepare('SELECT value FROM settings WHERE key=?').get(k)?.value||'';
function tashkentToday(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tashkent'}).format(new Date())}
function tashkentTime(){return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tashkent',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date())}
function verifySecret(){return process.env.VERIFY_SECRET||setting('verify_secret')||crypto.randomBytes(32).toString('hex')}
function signDoc(reqId){return crypto.createHmac('sha256',verifySecret()).update('doc:'+Number(reqId)).digest('hex').slice(0,24)}
function verifySig(reqId,sig){const expected=signDoc(reqId);if(typeof sig!=='string'||sig.length!==expected.length)return false;try{return crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expected))}catch{return false}}
const escHtml=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function periodOf(id){const s=db.prepare('SELECT p_start,p_end FROM students WHERE id=?').get(id);return s?.p_start?{start:s.p_start,end:s.p_end||''}:{start:setting('period_start'),end:setting('period_end')}}
function cleanExtra(v){if(!v||typeof v!=='object'||Array.isArray(v))return null;const out={};for(const [k,val] of Object.entries(v).slice(0,30)){const key=String(k).trim().slice(0,60),value=String(val??'').trim().slice(0,300);if(key&&value)out[key]=value}return Object.keys(out).length?JSON.stringify(out):null}
function allOrgs(){return db.prepare('SELECT id,name,code FROM organizations ORDER BY id').all()}
function photoScope(viewer){
  if(viewer.role==='admin')return {where:'1=1',params:[]};
  if(viewer.role==='teacher'){
    return {where:'p.account_id=? OR p.account_id IN (SELECT id FROM students WHERE teacher=?)',params:[viewer.id,viewer.id]};
  }
  if(viewer.role==='org'){
    return {where:'p.account_id IN (SELECT student FROM requests WHERE org=?)',params:[viewer.org]};
  }
  return {where:'p.account_id=?',params:[viewer.id]};
}
function snapshot(a){
  const orgList=allOrgs();
  const {where,params}=photoScope(a);
  const photos=Object.fromEntries(db.prepare(
    `SELECT p.account_id,p.version FROM account_photos p WHERE ${where} ORDER BY p.account_id`
  ).all(...params).map(row=>[row.account_id,row.version]));
  if(a.role==='teacher'){const mine="(SELECT id FROM students WHERE teacher=?)";const q=(sql)=>db.prepare(sql).all(a.id);const logins=new Map(db.prepare("SELECT id,login FROM accounts WHERE role='report'").all().map(r=>[r.id,r.login]));return {orgs:orgList,photos,students:q('SELECT * FROM students WHERE teacher=? ORDER BY id').map(s=>({...s,login:logins.get(s.id)||null})),requests:q(`SELECT * FROM requests WHERE student IN ${mine} ORDER BY id`),tasks:q(`SELECT * FROM tasks WHERE student IN ${mine} ORDER BY id`),reviews:q(`SELECT * FROM reviews WHERE student IN ${mine} ORDER BY id`),reports:q(`${REPORT_COLS} WHERE student IN ${mine} ORDER BY id`),finals:q(`SELECT * FROM finals WHERE student IN ${mine} ORDER BY id`),attendance:q(`SELECT * FROM attendance WHERE student IN ${mine} ORDER BY date DESC, id DESC`),teachers:db.prepare('SELECT * FROM teachers WHERE id=?').all(a.id),settings:{period:{start:setting('period_start'),end:setting('period_end')}}}}
  const base=snapshotBase(a);let teachers,finals;if(isStaff(a)){teachers=db.prepare('SELECT * FROM teachers ORDER BY id').all();finals=db.prepare('SELECT * FROM finals ORDER BY id').all();const logins=db.prepare("SELECT id,login FROM accounts WHERE role='report'").all(),map=new Map(logins.map(r=>[r.id,r.login]));base.students=base.students.map(s=>({...s,login:map.get(s.id)||null}))}else if(a.role==='org'){teachers=db.prepare('SELECT DISTINCT t.* FROM teachers t JOIN students s ON s.teacher=t.id JOIN requests r ON r.student=s.id WHERE r.org=? ORDER BY t.id').all(a.org);finals=db.prepare('SELECT * FROM finals WHERE org=? ORDER BY id').all(a.org)}else{teachers=db.prepare('SELECT t.* FROM teachers t JOIN students s ON s.teacher=t.id WHERE s.id=?').all(a.id);finals=db.prepare('SELECT * FROM finals WHERE student=? ORDER BY id').all(a.id)}const out={orgs:orgList,photos,...base,teachers,finals,settings:{period:{start:setting('period_start'),end:setting('period_end')}}};if(a.role==='admin')out.accounts=db.prepare("SELECT id,role,org,name,login FROM accounts WHERE role!='report' ORDER BY role,id").all();return out}
function snapshotBase(a){let students,requests,tasks,reviews,reports,attendance;if(isStaff(a)){students=db.prepare('SELECT * FROM students ORDER BY id').all();requests=db.prepare('SELECT * FROM requests ORDER BY id').all();tasks=db.prepare('SELECT * FROM tasks ORDER BY id').all();reviews=db.prepare('SELECT * FROM reviews ORDER BY id').all();reports=db.prepare(REPORT_COLS+' ORDER BY id').all();attendance=db.prepare('SELECT * FROM attendance ORDER BY date DESC, id DESC').all()}else if(a.role==='org'){students=db.prepare('SELECT DISTINCT s.* FROM students s JOIN requests r ON r.student=s.id WHERE r.org=? ORDER BY s.id').all(a.org);requests=db.prepare('SELECT * FROM requests WHERE org=? ORDER BY id').all(a.org);tasks=db.prepare('SELECT * FROM tasks WHERE org=? ORDER BY id').all(a.org);reviews=db.prepare('SELECT * FROM reviews WHERE org=? ORDER BY id').all(a.org);reports=db.prepare(REPORT_COLS+' WHERE org=? ORDER BY id').all(a.org);attendance=db.prepare('SELECT * FROM attendance WHERE org=? ORDER BY date DESC, id DESC').all(a.org)}else{students=db.prepare('SELECT * FROM students WHERE id=?').all(a.id);requests=db.prepare('SELECT * FROM requests WHERE student=? ORDER BY id').all(a.id);tasks=db.prepare('SELECT * FROM tasks WHERE student=? ORDER BY id').all(a.id);reviews=db.prepare('SELECT * FROM reviews WHERE student=? ORDER BY id').all(a.id);reports=db.prepare(REPORT_COLS+' WHERE student=? ORDER BY id').all(a.id);attendance=db.prepare('SELECT * FROM attendance WHERE student=? ORDER BY date DESC, id DESC').all(a.id)}return {students,requests,tasks,reviews,reports,attendance}}

// Live updates: every open panel keeps a Server-Sent Events stream and reloads its state when anything changes.
let stateVersion=1;
const liveClients=new Set();
function broadcast(){stateVersion++;for(const c of liveClients){try{c.write(`data: ${stateVersion}\n\n`)}catch{liveClients.delete(c)}}}
setInterval(()=>{for(const c of liveClients){try{c.write(': ping\n\n')}catch{liveClients.delete(c)}}},25000).unref();

// Login brute-force protection
const loginAttempts=new Map();
const LOGIN_WINDOW=5*60*1000;
function clientIp(req){const fwd=req.headers['x-forwarded-for'];return (fwd?String(fwd).split(',')[0]:req.socket.remoteAddress||'unknown').trim()}
function checkRateLimit(ip,who){
  const now=Date.now();
  if(loginAttempts.size>2000)for(const [k,v] of loginAttempts)if(now-v.start>LOGIN_WINDOW)loginAttempts.delete(k);
  const ipKey='ip:'+ip, accKey='acc:'+ip+'|'+who.toLowerCase();
  const ipRec=loginAttempts.get(ipKey), accRec=loginAttempts.get(accKey);
  if((accRec&&now-accRec.start<LOGIN_WINDOW&&accRec.count>=10)||(ipRec&&now-ipRec.start<LOGIN_WINDOW&&ipRec.count>=25)){
    bad('Juda ko‘p noto‘g‘ri urinish. 5 daqiqadan so‘ng qayta urinib ko‘ring.',429);
  }
}
function recordLoginFailure(ip,who){
  const now=Date.now();
  for(const key of ['ip:'+ip,'acc:'+ip+'|'+who.toLowerCase()]){
    const cur=loginAttempts.get(key);
    if(!cur||now-cur.start>=LOGIN_WINDOW)loginAttempts.set(key,{count:1,start:now});
    else cur.count++;
  }
}
function clearLoginFailure(ip,who){loginAttempts.delete('acc:'+ip+'|'+who.toLowerCase())}

function tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
function bad(msg,status=400){const e=new Error(msg);e.status=status;throw e}function requireRole(a,...roles){if(!a||!roles.includes(a.role))bad('Bu amal uchun ruxsat yo‘q.',403)}function text(v,max=2000){if(typeof v!=='string'||!v.trim()||v.length>max)bad('Ma’lumot noto‘g‘ri yoki juda uzun.');return v.trim()}
function validOrg(v){let n=Number(v);if(!Number.isInteger(n)||n<0||!db.prepare('SELECT id FROM organizations WHERE id=?').get(n))bad('Tashkilot noto‘g‘ri.');return n}
function date(v,optional=false){if(optional&&!v)return '';if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))bad('Sana noto‘g‘ri.');return v}
const isHttps=req=>String(req.headers['x-forwarded-proto']||'').split(',')[0].trim()==='https'||!!req.socket.encrypted;
const cookieAttr=req=>isHttps(req)?'HttpOnly; SameSite=None; Secure; Path=/':'HttpOnly; SameSite=Lax; Path=/';

const FAVICON_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0b2440"/><path d="M7 10h18v3H17.5v11h-3V13H7z" fill="#ffffff"/><circle cx="24" cy="22" r="3.5" fill="#18863c"/></svg>';
installDemoProfilePhotos();
http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost');
if(url.pathname==='/favicon.ico'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'image/svg+xml; charset=utf-8','Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'});return res.end(FAVICON_SVG)}
if((url.pathname==='/'||url.pathname==='/admin'||url.pathname==='/admin/')&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});return fs.createReadStream(path.join(root,'public/index.html')).pipe(res)}
if(url.pathname==='/verify'&&req.method==='GET'){
  const reqId=Number(url.searchParams.get('id')),sig=url.searchParams.get('sig')||'',docType=url.searchParams.get('doc')==='contract'?'3 tomonlama amaliyot shartnomasi':'Amaliyot yo‘llanmasi';
  const row=Number.isInteger(reqId)&&reqId>0?db.prepare("SELECT r.*,s.name AS student_name,s.dept,s.course,s.teacher,o.name AS org_name,o.code AS org_code FROM requests r JOIN students s ON s.id=r.student JOIN organizations o ON o.id=r.org WHERE r.id=? AND r.status='accepted'").get(reqId):null;
  const ok=!!row&&verifySig(reqId,sig);
  const tch=row?.teacher?db.prepare('SELECT name FROM teachers WHERE id=?').get(row.teacher):null;
  const p=row?periodOf(row.student):{start:'',end:''};
  const periodVer=p.start?(p.end?p.start.split('-').reverse().join('.')+' — '+p.end.split('-').reverse().join('.'):p.start.split('-').reverse().join('.')+' dan'):'Belgilanmagan';
  const body=ok
    ?`<div class="badge ok">HAQIQIY HUJJAT</div><h1>TIFT Universiteti</h1><p class="sub">${escHtml(docType)} tasdiqlandi</p><dl><div><dt>Hujjat raqami</dt><dd>TIFT-${String(row.id).padStart(5,'0')}</dd></div><div><dt>Talaba</dt><dd>${escHtml(row.student_name)} (${escHtml(row.student)})</dd></div><div><dt>Kafedra / kurs</dt><dd>${escHtml(row.dept)}${row.course?' · '+row.course+'-kurs':''}</dd></div><div><dt>Hamkor tashkilot</dt><dd>${escHtml(row.org_name)} (${escHtml(row.org_code)})</dd></div><div><dt>Amaliyot rahbari</dt><dd>${tch?escHtml(tch.name):'Biriktirilmagan'}</dd></div><div><dt>Amaliyot muddati</dt><dd>${escHtml(periodVer)}</dd></div></dl>`
    :`<div class="badge bad">TASDIQLANMADI</div><h1>Hujjat topilmadi</h1><p class="sub">Ushbu QR-kod noto‘g‘ri, muddati tugagan yoki amaliyot yo‘llanmasi bekor qilingan.</p>`;
  res.writeHead(ok?200:404,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
  return res.end(`<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TIFT · Hujjat tekshiruvi</title><style>body{margin:0;background:#f4f6fa;color:#0f172a;font:15px/1.55 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:20px}.card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;max-width:480px;width:100%;box-shadow:0 8px 24px rgba(15,23,42,.08)}.badge{display:inline-block;padding:4px 10px;border-radius:6px;font-size:12px;font-weight:700;letter-spacing:.04em}.ok{background:#e8f6ec;color:#18863c}.bad{background:#fdecec;color:#c53030}h1{margin:12px 0 4px;font-size:22px}.sub{color:#526176;margin:0 0 18px}dl{margin:0;border-top:1px solid #e2e8f0}dl>div{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid #e2e8f0}dt{color:#526176}dd{margin:0;font-weight:600;text-align:right}</style></head><body><section class="card">${body}</section></body></html>`);
}
if(url.pathname==='/api/meta'&&req.method==='GET'){const orgList=allOrgs(),admRow=db.prepare("SELECT salt,hash FROM accounts WHERE id='ADM-001'").get();return output(res,200,{orgs:orgList,depts,orgCount:orgList.length,adminDefaultPw:!!(admRow&&checkHash(DEFAULT_STUDENT_PASSWORD,admRow))})}
if(url.pathname==='/api/events'&&req.method==='GET'){if(!account(req))return output(res,401,{error:'Tizimga qayta kiring.'});res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store','Connection':'keep-alive','X-Accel-Buffering':'no','X-Content-Type-Options':'nosniff'});res.write(`retry: 3000\ndata: ${stateVersion}\n\n`);liveClients.add(res);req.on('close',()=>liveClients.delete(res));return}
if(url.pathname==='/api/profile-photo'&&req.method==='GET'){
  const viewer=account(req);
  if(!viewer)return output(res,401,{error:'Tizimga qayta kiring.'});
  const id=url.searchParams.get('id');
  if(!id||id.length>80)return output(res,404,{error:'Profil rasmi topilmadi.'});
  const {where,params}=photoScope(viewer);
  const row=db.prepare(`SELECT p.photo,p.version FROM account_photos p WHERE p.account_id=? AND (${where})`).get(id,...params);
  if(!row)return output(res,404,{error:'Profil rasmi topilmadi.'});
  const etag='"'+row.version+'"';
  const headers={'Cache-Control':'private, no-cache','ETag':etag,'X-Content-Type-Options':'nosniff'};
  if(req.headers['if-none-match']===etag){res.writeHead(304,headers);return res.end()}
  res.writeHead(200,{...headers,'Content-Type':'image/jpeg','Content-Length':row.photo.length});
  return res.end(row.photo);
}
if(!url.pathname.startsWith('/api/'))return output(res,404,{error:'Sahifa topilmadi.'});
if(req.method!=='POST')return output(res,405,{error:'Usul noto‘g‘ri.'});
const origin=req.headers.origin;if(origin&&origin!=='null'){const u=new URL(origin),fwdHosts=String(req.headers['x-forwarded-host']||'').split(',').map(s=>s.trim()).filter(Boolean);if(u.host!==req.headers.host&&!fwdHosts.includes(u.host))bad('So‘rov manbasi noto‘g‘ri.',403)}
if(req.headers['content-type']!=='application/json')bad('Noto‘g‘ri so‘rov.',400);
const data=await read(req),a=account(req),cAttr=cookieAttr(req);

if(url.pathname==='/api/session'){
  const user=restoreAccount(req);
  if(!user){const admRow=db.prepare("SELECT salt,hash FROM accounts WHERE id='ADM-001'").get();return output(res,200,{session:null,orgs:allOrgs(),adminDefaultPw:!!(admRow&&checkHash(DEFAULT_STUDENT_PASSWORD,admRow))})}
  return output(res,200,{session:{type:user.role,id:user.id,org:user.org,name:user.name||null,login:user.login||null,mustChange:false},state:snapshot(user),version:stateVersion});
}
if(url.pathname==='/api/login'){
  let who=String(data.id||'').trim(),pw=String(data.password||''),ip=clientIp(req);
  if(pw.length>128||who.length>80)bad('Kirish ma’lumotlari noto‘g‘ri.',401);
  if(data.type==='uni')bad('«Universitet xodimi» bo‘limi olib tashlandi. Administrator yoki o‘qituvchi sifatida kiring.',401);
  checkRateLimit(ip,who);
  let user=db.prepare('SELECT * FROM accounts WHERE id=?').get(who.toUpperCase())||db.prepare('SELECT * FROM accounts WHERE login=? COLLATE NOCASE').get(who);
  let ok=user&&checkHash(pw,user)&&user.role===data.type;
  if(!ok){recordLoginFailure(ip,who);bad('ID yoki parol noto‘g‘ri.',401)}
  clearLoginFailure(ip,who);
  let raw=crypto.randomBytes(32).toString('hex'),hash=crypto.createHash('sha256').update(raw).digest('hex');
  db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash,user.id,Date.now()+8*3600000);
  return output(res,200,{session:{type:user.role,id:user.id,org:user.org,name:user.name||null,login:user.login||null,mustChange:false},state:snapshot(user),version:stateVersion},{'Set-Cookie':[`tift_${user.role}=${raw}; ${cAttr}; Max-Age=28800`,`tift_session=; ${cAttr}; Max-Age=0`]});
}
if(url.pathname==='/api/logout'){
  const lr=reqRole(req),lt=sessionToken(req);
  if(lt)db.prepare('DELETE FROM sessions WHERE token=?').run(crypto.createHash('sha256').update(lt).digest('hex'));
  return output(res,200,{ok:true},{'Set-Cookie':[...(lr?[`tift_${lr}=; ${cAttr}; Max-Age=0`]:[]),`tift_session=; ${cAttr}; Max-Age=0`]});
}
if(!a)bad('Tizimga qayta kiring.',401);
if(url.pathname==='/api/state'){
  if(!data.force&&Number(data.version)===stateVersion)return output(res,200,{unchanged:true,version:stateVersion});
  return output(res,200,{state:snapshot(a),version:stateVersion});
}
if(url.pathname==='/api/file'){const id=Number(data.id);if(!Number.isInteger(id)||id<1)bad('Fayl topilmadi.',404);const r=db.prepare('SELECT student,org,filename,file FROM reports WHERE id=?').get(id);if(!r||!r.file||(a.role==='org'&&r.org!==a.org)||(a.role==='report'&&r.student!==a.id)||(a.role==='teacher'&&!db.prepare('SELECT id FROM students WHERE id=? AND teacher=?').get(r.student,a.id)))bad('Fayl topilmadi.',404);const file=readReportFile(r.file);if(!file)bad('Fayl topilmadi.',404);return output(res,200,{filename:r.filename,file})}
if(url.pathname==='/api/password'){let old=String(data.old||''),next=String(data.next||'');if(old.length>128||!checkHash(old,a))bad('Eski parol noto‘g‘ri.',401);if(next.length<8||next.length>128)bad('Yangi parol kamida 8 ta belgidan iborat bo‘lsin.');if(next===old)bad('Yangi parol eskisidan farq qilishi kerak.');let salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync(next,salt,64).toString('hex');const rawTok=sessionToken(req),curTok=rawTok?crypto.createHash('sha256').update(rawTok).digest('hex'):'';tx(()=>{db.prepare('UPDATE accounts SET salt=?,hash=?,must_change=0 WHERE id=?').run(salt,hash,a.id);db.prepare('DELETE FROM sessions WHERE account_id=? AND token<>?').run(a.id,curTok)});return output(res,200,{ok:true,state:snapshot(a),version:stateVersion})}
if(url.pathname==='/api/profile-photo'){
  requireRole(a,'report','teacher','admin');
  const id=data.id==null?a.id:text(data.id,80);
  if(id!==a.id&&a.role!=='admin')bad('Bu profil rasmini tahrirlash uchun ruxsat yo‘q.',403);
  const target=db.prepare("SELECT id FROM accounts WHERE id=? AND role IN ('report','teacher','admin')").get(id);
  if(!target)bad('Profil topilmadi.',404);
  if(data.remove===true){
    db.prepare('DELETE FROM account_photos WHERE account_id=?').run(id);
  }else{
    const encoded=typeof data.photo==='string'&&data.photo.length<=175000
      ? /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(data.photo)?.[1]
      : null;
    if(!encoded)bad('Profil rasmi noto‘g‘ri yoki juda katta.');
    const photo=Buffer.from(encoded,'base64');
    if(photo.length<4||photo.length>128*1024||photo[0]!==0xff||photo[1]!==0xd8||
       photo[photo.length-2]!==0xff||photo[photo.length-1]!==0xd9){
      bad('Profil rasmi JPEG formatida va 128 KB gacha bo‘lishi kerak.');
    }
    const version=crypto.randomBytes(12).toString('hex');
    db.prepare(`INSERT INTO account_photos(account_id,version,photo) VALUES (?,?,?)
      ON CONFLICT(account_id) DO UPDATE SET version=excluded.version,photo=excluded.photo`).run(id,version,photo);
  }
  broadcast();
  return output(res,200,{state:snapshot(a),version:stateVersion});
}
if(url.pathname==='/api/student'||url.pathname==='/api/import'){requireRole(a,'uni','admin');const list=url.pathname==='/api/import'?(Array.isArray(data.students)?data.students:[]):[data];if(!list.length)bad('Ro‘yxat bo‘sh.');if(list.length>3000)bad('Bir martada ko‘pi bilan 3000 ta talaba yuklash mumkin.');
  const rows=list.map((r,i)=>{const at=list.length>1?`${i+1}-qator: `:'',name=typeof r?.name==='string'?r.name.trim().replace(/\s+/g,' '):'',dept=typeof r?.dept==='string'?r.dept.trim().replace(/\s+/g,' ').slice(0,150):'',c=Number(r?.course),course=Number.isInteger(c)&&c>=1&&c<=6?c:0;if(!name||name.length>150)bad(at+'F.I.Sh. kiritilmagan yoki juda uzun.');return {name,dept,course,extra:cleanExtra(r?.extra)}});
  const {salt,hash}=makeHash(DEFAULT_STUDENT_PASSWORD),created=[];db.exec('BEGIN IMMEDIATE');try{let n=nextNumber('students','TAL');const addS=db.prepare('INSERT INTO students(id,name,dept,course,extra) VALUES (?,?,?,?,?)'),addA=db.prepare("INSERT INTO accounts(id,role,org,salt,hash,login,must_change) VALUES (?,'report',NULL,?,?,?,0)");for(const r of rows){const id='TAL-'+pad(n++),login=uniqueLogin(r.name);addS.run(id,r.name,r.dept,r.course,r.extra);addA.run(id,salt,hash,login);created.push({id,login,name:r.name,dept:r.dept,course:r.course})}db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}broadcast();return output(res,200,{state:snapshot(a),version:stateVersion,created,password:DEFAULT_STUDENT_PASSWORD,student:created[0]})}
if(url.pathname==='/api/assign'){requireRole(a,'uni','admin');const ids=Array.isArray(data.students)?[...new Set(data.students.map(String))]:[];if(!ids.length||ids.length>1000)bad('Avval talabalarni tanlang.');const org=data.org===''||data.org==null?null:validOrg(data.org),teacher=data.teacher?text(data.teacher,20):null;let period=null;if(data.period?.mode==='set'){const ps=date(data.period.start),pe=date(data.period.end);if(pe<ps)bad('Tugash sanasi boshlanishidan oldin bo‘lmasin.');period=[ps,pe]}else if(data.period?.mode==='clear')period=[null,null];if(org===null&&!teacher&&!period)bad('Tashkilot, o‘qituvchi yoki muddatni tanlang.');if(teacher&&!db.prepare('SELECT id FROM teachers WHERE id=?').get(teacher))bad('O‘qituvchi topilmadi.');const exists=db.prepare('SELECT id FROM students WHERE id=?');for(const id of ids)if(!exists.get(id))bad('Talaba topilmadi: '+id);let sent=0,duplicate=0,placed=0;db.exec('BEGIN IMMEDIATE');try{const setTeacher=db.prepare('UPDATE students SET teacher=? WHERE id=?'),open=db.prepare("SELECT id FROM requests WHERE student=? AND org=? AND status!='rejected'"),inPractice=db.prepare("SELECT id FROM requests WHERE student=? AND status='accepted'"),add=db.prepare("INSERT INTO requests(student,org,status) VALUES (?,?,'pending')");const setPeriod=db.prepare('UPDATE students SET p_start=?,p_end=? WHERE id=?');for(const id of ids){if(teacher)setTeacher.run(teacher,id);if(period)setPeriod.run(period[0],period[1],id);if(org!==null){if(open.get(id,org))duplicate++;else if(inPractice.get(id))placed++;else{add.run(id,org);sent++}}}db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}broadcast();return output(res,200,{state:snapshot(a),version:stateVersion,result:{count:ids.length,sent,duplicate,placed,teacher:!!teacher,org,period:period?(period[0]?'set':'clear'):null}})}
else if(url.pathname==='/api/period'){requireRole(a,'uni','admin');const start=data.start?date(data.start):'',end=data.end?date(data.end):'';if(!!start!==!!end)bad('Boshlanish va tugash sanasini birga kiriting.');if(end&&end<start)bad('Tugash sanasi boshlanishidan oldin bo‘lmasin.');const put=db.prepare('INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');if(start){put.run('period_start',start);put.run('period_end',end)}else db.prepare("DELETE FROM settings WHERE key IN ('period_start','period_end')").run()}
else if(url.pathname==='/api/org'){requireRole(a,'admin');const name=text(data.name,150);let oid,code;db.exec('BEGIN IMMEDIATE');try{const row=db.prepare('SELECT COALESCE(MAX(id),-1)+1 AS next FROM organizations').get();oid=Number(row.next);const nextNum=Math.max(oid+1,nextNumber('accounts','TAS'));code='TAS-'+pad(nextNum);db.prepare('INSERT INTO organizations(id,name,code) VALUES (?,?,?)').run(oid,name,code);const {salt,hash}=makeHash(DEFAULT_STUDENT_PASSWORD);db.prepare("INSERT INTO accounts(id,role,org,salt,hash,name,must_change) VALUES (?,'org',?,?,?,?,0)").run(code,oid,salt,hash,name);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}broadcast();return output(res,200,{state:snapshot(a),version:stateVersion,organization:{id:oid,name,code,password:DEFAULT_STUDENT_PASSWORD}})}
else if(url.pathname==='/api/teacher'){requireRole(a,'uni','admin');const name=text(data.name,100),dept=text(data.dept,150);let tid,tlogin;db.exec('BEGIN IMMEDIATE');try{tid='OQT-'+pad(nextNumber('teachers','OQT'));tlogin=uniqueLogin(name);db.prepare('INSERT INTO teachers(id,name,dept) VALUES (?,?,?)').run(tid,name,dept);const {salt,hash}=makeHash(DEFAULT_STUDENT_PASSWORD);db.prepare("INSERT INTO accounts(id,role,org,salt,hash,name,login,must_change) VALUES (?,'teacher',NULL,?,?,?,?,0)").run(tid,salt,hash,name,tlogin);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}broadcast();return output(res,200,{state:snapshot(a),version:stateVersion,teacher:{id:tid,name,login:tlogin,password:DEFAULT_STUDENT_PASSWORD}})}
else if(url.pathname==='/api/staff'){requireRole(a,'admin');const name=text(data.name,100),role=data.role==='admin'?'admin':bad('Rol noto‘g‘ri.'),password=tempPassword(),{salt,hash}=makeHash(password);let id;db.exec('BEGIN IMMEDIATE');try{id='ADM-'+pad(nextNumber('accounts','ADM'));db.prepare('INSERT INTO accounts(id,role,org,salt,hash,name,must_change) VALUES (?,?,NULL,?,?,?,0)').run(id,role,salt,hash,name);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}broadcast();return output(res,200,{state:snapshot(a),version:stateVersion,account:{id,name,role,temporaryPassword:password}})}
else if(url.pathname==='/api/reset'){requireRole(a,'admin');const key=text(data.id,80),target=db.prepare('SELECT id,role,login FROM accounts WHERE id=?').get(key.toUpperCase())||db.prepare('SELECT id,role,login FROM accounts WHERE login=? COLLATE NOCASE').get(key);if(!target)bad('Hisob topilmadi.',404);if(target.id===a.id)bad('O‘z parolingizni «Parolni o‘zgartirish» orqali almashtiring.');const password=['report','teacher','org'].includes(target.role)?DEFAULT_STUDENT_PASSWORD:tempPassword(),{salt,hash}=makeHash(password);db.prepare('UPDATE accounts SET salt=?,hash=?,must_change=0 WHERE id=?').run(salt,hash,target.id);db.prepare('DELETE FROM sessions WHERE account_id=?').run(target.id);return output(res,200,{account:{id:target.id,login:target.login,role:target.role,temporaryPassword:password}})}
else if(url.pathname==='/api/final'){requireRole(a,'org','admin');const forg=a.role==='admin'?validOrg(data.org):a.org;const id=text(data.student,20);if(!accepted(id,forg))bad('Talaba tashkilotga qabul qilinmagan.',403);const c=[1,2,3,4,5].map(i=>{const v=Number(data['c'+i]);if(!Number.isInteger(v)||v<0||v>20)bad('Har bir mezon 0 dan 20 gacha butun ball bo‘lishi kerak.');return v}),score=c.reduce((x,y)=>x+y,0),note=data.text==null||data.text===''?'':text(data.text);db.prepare("INSERT INTO finals(student,org,c1,c2,c3,c4,c5,score,grade,text,updated) VALUES (?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(student,org) DO UPDATE SET c1=excluded.c1,c2=excluded.c2,c3=excluded.c3,c4=excluded.c4,c5=excluded.c5,score=excluded.score,grade=excluded.grade,text=excluded.text,updated=CURRENT_TIMESTAMP").run(id,forg,...c,score,finalGrade(score),note)}
else if(url.pathname==='/api/admin'){requireRole(a,'admin');const act=String(data.action||''),num=()=>{const n=Number(data.id);if(!Number.isInteger(n)||n<1)bad('Yozuv topilmadi.',404);return n},sid=()=>{const id=text(data.id,20);if(!db.prepare('SELECT id FROM students WHERE id=?').get(id))bad('Talaba topilmadi.',404);return id},gone=r=>{if(!r.changes)bad('Yozuv topilmadi yoki allaqachon o‘chirilgan.',404)};
  if(act==='student-update'){const id=sid(),name=text(data.name,150),dept=String(data.dept||'').trim().replace(/\s+/g,' ').slice(0,150),c=Number(data.course),course=Number.isInteger(c)&&c>=1&&c<=6?c:0,teacher=data.teacher?text(data.teacher,20):null;if(teacher&&!db.prepare('SELECT id FROM teachers WHERE id=?').get(teacher))bad('O‘qituvchi topilmadi.');db.prepare('UPDATE students SET name=?,dept=?,course=?,teacher=? WHERE id=?').run(name,dept,course,teacher,id)}
  else if(act==='student-delete'){const id=sid(),repFiles=db.prepare('SELECT file FROM reports WHERE student=?').all(id);tx(()=>{db.prepare('UPDATE reports SET task_id=NULL WHERE student=?').run(id);for(const q of ['DELETE FROM reviews WHERE student=?','DELETE FROM finals WHERE student=?','DELETE FROM attendance WHERE student=?','DELETE FROM tasks WHERE student=?','DELETE FROM requests WHERE student=?','DELETE FROM reports WHERE student=?','DELETE FROM sessions WHERE account_id=?','DELETE FROM accounts WHERE id=?','DELETE FROM students WHERE id=?'])db.prepare(q).run(id)});deleteReportFiles(repFiles)}
  else if(act==='org-update'){const oid=validOrg(data.id),name=text(data.name,150);gone(db.prepare('UPDATE organizations SET name=? WHERE id=?').run(name,oid));db.prepare("UPDATE accounts SET name=? WHERE org=? AND role='org'").run(name,oid)}
  else if(act==='org-delete'){const oid=validOrg(data.id),repFiles=db.prepare('SELECT file FROM reports WHERE org=?').all(oid),acc=db.prepare("SELECT id FROM accounts WHERE org=? AND role='org'").get(oid);tx(()=>{db.prepare('UPDATE reports SET task_id=NULL WHERE org=?').run(oid);for(const q of ['DELETE FROM reviews WHERE org=?','DELETE FROM finals WHERE org=?','DELETE FROM attendance WHERE org=?','DELETE FROM tasks WHERE org=?','DELETE FROM requests WHERE org=?','DELETE FROM reports WHERE org=?'])db.prepare(q).run(oid);if(acc){db.prepare('DELETE FROM sessions WHERE account_id=?').run(acc.id);db.prepare('DELETE FROM accounts WHERE id=?').run(acc.id)}gone(db.prepare('DELETE FROM organizations WHERE id=?').run(oid))});deleteReportFiles(repFiles)}
  else if(act==='request-status'){const st=['accepted','rejected','pending'].includes(data.status)?data.status:bad('Holat noto‘g‘ri.');gone(db.prepare('UPDATE requests SET status=? WHERE id=?').run(st,num()))}
  else if(act==='request-delete')gone(db.prepare('DELETE FROM requests WHERE id=?').run(num()));
  else if(act==='report-delete'){const id=num(),repFiles=db.prepare('SELECT file FROM reports WHERE id=?').all(id);tx(()=>{db.prepare('DELETE FROM reviews WHERE report_id=?').run(id);gone(db.prepare('DELETE FROM reports WHERE id=?').run(id))});deleteReportFiles(repFiles)}
  else if(act==='review-delete')gone(db.prepare('DELETE FROM reviews WHERE id=?').run(num()));
  else if(act==='final-delete')gone(db.prepare('DELETE FROM finals WHERE id=?').run(num()));
  else if(act==='task-delete'){const tid=num();tx(()=>{db.prepare('UPDATE reports SET task_id=NULL WHERE task_id=?').run(tid);gone(db.prepare('DELETE FROM tasks WHERE id=?').run(tid))})}
  else if(act==='attendance-delete')gone(db.prepare('DELETE FROM attendance WHERE id=?').run(num()));
  else if(act==='teacher-update'){const id=text(data.id,20),name=text(data.name,100),dept=text(data.dept,150);gone(db.prepare('UPDATE teachers SET name=?,dept=? WHERE id=?').run(name,dept,id));db.prepare("UPDATE accounts SET name=? WHERE id=? AND role='teacher'").run(name,id)}
  else if(act==='teacher-delete'){const id=text(data.id,20);tx(()=>{db.prepare('UPDATE students SET teacher=NULL WHERE teacher=?').run(id);db.prepare('DELETE FROM sessions WHERE account_id=?').run(id);db.prepare("DELETE FROM accounts WHERE id=? AND role='teacher'").run(id);gone(db.prepare('DELETE FROM teachers WHERE id=?').run(id))})}
  else if(act==='account-delete'){const id=text(data.id,20),target=db.prepare('SELECT id,role FROM accounts WHERE id=?').get(id);if(!target||target.role!=='admin')bad('Faqat administrator hisobini shu yerdan o‘chirish mumkin.');if(id===a.id)bad('O‘z hisobingizni o‘chira olmaysiz.');tx(()=>{db.prepare('DELETE FROM sessions WHERE account_id=?').run(id);db.prepare('DELETE FROM accounts WHERE id=?').run(id)})}
  else bad('Amal noto‘g‘ri.')}
else if(url.pathname==='/api/request'){requireRole(a,'uni','admin');const student=text(data.student,20),org=validOrg(data.org);if(!db.prepare('SELECT id FROM students WHERE id=?').get(student))bad('Talaba topilmadi.');if(db.prepare("SELECT id FROM requests WHERE student=? AND org=? AND status!='rejected'").get(student,org))bad('Bu talabaga ushbu tashkilotga so‘rov allaqachon yuborilgan.');db.prepare("INSERT INTO requests(student,org,status) VALUES (?,?,'pending')").run(student,org)}
else if(url.pathname==='/api/decision'){requireRole(a,'org');let status=data.decision==='accept'?'accepted':data.decision==='reject'?'rejected':null;if(!status)bad('Amal noto‘g‘ri.');let result=db.prepare("UPDATE requests SET status=? WHERE id=? AND org=? AND status='pending'").run(status,Number(data.id),a.org);if(!result.changes)bad('So‘rov topilmadi yoki avval ko‘rib chiqilgan.')}
else if(url.pathname==='/api/task'){requireRole(a,'org','admin');const torg=a.role==='admin'?validOrg(data.org):a.org;let id=text(data.student,20);if(!accepted(id,torg))bad('Talaba tashkilotga qabul qilinmagan.',403);db.prepare("INSERT INTO tasks(student,org,text,date,status) VALUES (?,?,?,?,'pending')").run(id,torg,text(data.text),date(data.date,true))}
else if(url.pathname==='/api/task-status'){requireRole(a,'report','org','admin');const tid=Number(data.id),st=['pending','in_progress','done'].includes(data.status)?data.status:bad('Vazifa holati noto‘g‘ri.');if(!Number.isInteger(tid)||tid<1)bad('Vazifa topilmadi.',404);const t=db.prepare('SELECT * FROM tasks WHERE id=?').get(tid);if(!t)bad('Vazifa topilmadi.',404);if(a.role==='report'&&t.student!==a.id)bad('Ruxsat yo‘q.',403);if(a.role==='org'&&t.org!==a.org)bad('Ruxsat yo‘q.',403);db.prepare('UPDATE tasks SET status=? WHERE id=?').run(st,tid)}
else if(url.pathname==='/api/task-delete'){requireRole(a,'org','admin');const tid=Number(data.id);if(!Number.isInteger(tid)||tid<1)bad('Vazifa topilmadi.',404);const t=db.prepare('SELECT * FROM tasks WHERE id=?').get(tid);if(!t)bad('Vazifa topilmadi.',404);if(a.role==='org'&&t.org!==a.org)bad('Ruxsat yo‘q.',403);tx(()=>{db.prepare('UPDATE reports SET task_id=NULL WHERE task_id=?').run(tid);db.prepare('DELETE FROM tasks WHERE id=?').run(tid)})}
else if(url.pathname==='/api/attendance'){
  requireRole(a,'report','org','admin');
  const today=tashkentToday(),nowTime=tashkentTime();
  if(a.role==='report'){
    const org=validOrg(data.org);if(!accepted(a.id,org))bad('Tashkilot sizni qabul qilmagan.',403);
    const act=String(data.action||'');
    const p=periodOf(a.id);
    if(act==='checkin'||act==='checkout'){
      if(p.start&&today<p.start)bad(`Amaliyot ${p.start.split('-').reverse().join('.')} dan boshlanadi.`);
      if(p.end&&today>p.end)bad('Amaliyot muddati tugagan.');
      const cur=db.prepare('SELECT * FROM attendance WHERE student=? AND org=? AND date=?').get(a.id,org,today);
      if(act==='checkin'){
        if(cur&&cur.status==='present'&&cur.check_in)bad('Bugungi kelish vaqtingiz allaqachon belgilangan.');
        db.prepare("INSERT INTO attendance(student,org,date,status,check_in,check_out,reason,updated) VALUES (?,?,?,'present',?,'','',CURRENT_TIMESTAMP) ON CONFLICT(student,org,date) DO UPDATE SET status='present',check_in=CASE WHEN check_in<>'' THEN check_in ELSE excluded.check_in END,reason='',updated=CURRENT_TIMESTAMP").run(a.id,org,today,nowTime);
      }else{
        if(!cur||cur.status!=='present'||!cur.check_in)bad('Avval ishga kelganingizni belgilang.');
        db.prepare('UPDATE attendance SET check_out=?,updated=CURRENT_TIMESTAMP WHERE id=?').run(nowTime,cur.id);
      }
    }else if(act==='excused'){
      const day=date(data.date),reason=text(data.reason,400);
      if(p.start&&day<p.start)bad(`Amaliyot ${p.start.split('-').reverse().join('.')} dan boshlanadi.`);
      if(p.end&&day>p.end)bad('Tanlangan sana amaliyot muddatidan tashqarida.');
      db.prepare("INSERT INTO attendance(student,org,date,status,check_in,check_out,reason,updated) VALUES (?,?,?,'excused','','',?,CURRENT_TIMESTAMP) ON CONFLICT(student,org,date) DO UPDATE SET status='excused',check_in='',check_out='',reason=excluded.reason,updated=CURRENT_TIMESTAMP").run(a.id,org,day,reason);
    }else bad('Davomat amali noto‘g‘ri.');
  }else{
    const sid=text(data.student,20),org=a.role==='admin'?validOrg(data.org):a.org,day=date(data.date),st=['present','excused','absent'].includes(data.status)?data.status:bad('Davomat holati noto‘g‘ri.'),reason=data.reason==null||data.reason===''?'':text(data.reason,400);
    if(!accepted(sid,org))bad('Talaba tashkilotga qabul qilinmagan.',403);
    const p=periodOf(sid);
    if(p.start&&day<p.start)bad(`Amaliyot ${p.start.split('-').reverse().join('.')} dan boshlanadi.`);
    if(p.end&&day>p.end)bad('Tanlangan sana amaliyot muddatidan tashqarida.');
    if((st==='present'||st==='absent')&&day>today)bad('Kelajakdagi sana uchun Keldi yoki Kelmadi belgilab bo‘lmaydi.');
    const stampIn=st==='present'&&day===today?nowTime:'';
    db.prepare("INSERT INTO attendance(student,org,date,status,check_in,check_out,reason,updated) VALUES (?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(student,org,date) DO UPDATE SET status=excluded.status,check_in=CASE WHEN excluded.status='present' THEN CASE WHEN check_in<>'' THEN check_in ELSE excluded.check_in END ELSE '' END,check_out=CASE WHEN excluded.status='present' THEN check_out ELSE '' END,reason=excluded.reason,updated=CURRENT_TIMESTAMP").run(sid,org,day,st,stampIn,'',reason);
  }
}
else if(url.pathname==='/api/document'){
  requireRole(a,'report','teacher','org','admin');
  const sid=a.role==='report'?a.id:text(data.student,20),doc=data.doc==='contract'?'contract':'referral';
  const s=db.prepare('SELECT * FROM students WHERE id=?').get(sid);if(!s)bad('Talaba topilmadi.',404);
  if(a.role==='teacher'&&s.teacher!==a.id)bad('Ruxsat yo‘q.',403);
  const reqOrg=a.role==='org'?a.org:(data.org!=null&&data.org!==''?validOrg(data.org):null);
  const row=reqOrg!=null?db.prepare("SELECT * FROM requests WHERE student=? AND org=? AND status='accepted' ORDER BY id DESC").get(sid,reqOrg):db.prepare("SELECT * FROM requests WHERE student=? AND status='accepted' ORDER BY id DESC").get(sid);
  if(!row)bad('Avval talaba tashkilotga qabul qilinishi kerak.',403);
  const orgRow=db.prepare('SELECT * FROM organizations WHERE id=?').get(row.org),tch=s.teacher?db.prepare('SELECT * FROM teachers WHERE id=?').get(s.teacher):null;
  const proto=isHttps(req)?'https':'http',rawHost=String(req.headers['x-forwarded-host']||req.headers.host||'localhost:'+PORT).split(',')[0].trim();
  const host=/^[A-Za-z0-9.:-]+$/.test(rawHost)?rawHost:'localhost:'+PORT;
  const verifyUrl=`${proto}://${host}/verify?id=${row.id}&doc=${doc}&sig=${signDoc(row.id)}`;
  const qrSvg=await QRCode.toString(verifyUrl,{type:'svg',margin:1,width:132,color:{dark:'#0b2440',light:'#ffffff'}});
  return output(res,200,{doc,verifyUrl,qrSvg,info:{reqId:row.id,created:row.created,student:s,org:orgRow,teacher:tch,period:periodOf(s.id)}});
}
else if(url.pathname==='/api/review'&&a.role==='admin'){const st=data.status==='revision'?'revision':'approved',grade=st==='revision'?0:Number(data.grade),note=data.text==null||data.text===''?(st==='revision'?bad('Qayta ishlash sababini yozing.'):''):text(data.text);if(st==='approved'&&(!Number.isInteger(grade)||grade<1||grade>5))bad('Baho noto‘g‘ri.');const old=data.id?db.prepare('SELECT id,report_id FROM reviews WHERE id=?').get(Number(data.id)):data.report?db.prepare('SELECT id,report_id FROM reviews WHERE report_id=?').get(Number(data.report)):null;if(st==='revision'&&!old?.report_id&&!data.report)bad('Faqat hisobotni qayta ishlashga qaytarish mumkin.');if(old)db.prepare('UPDATE reviews SET grade=?,text=?,status=? WHERE id=?').run(grade,note,st,old.id);else{const id=text(data.student,20),rp=data.report?db.prepare('SELECT id,org FROM reports WHERE id=? AND student=?').get(Number(data.report),id):null;if(data.report&&!rp)bad('Hisobot topilmadi.',404);const rorg=rp?rp.org:validOrg(data.org);if(!accepted(id,rorg))bad('Talaba tashkilotga qabul qilinmagan.',403);db.prepare('INSERT INTO reviews(student,org,grade,text,report_id,status) VALUES (?,?,?,?,?,?)').run(id,rorg,grade,note,rp?rp.id:null,st)}}
else if(url.pathname==='/api/review'){requireRole(a,'org');let id=text(data.student,20),st=data.status==='revision'?'revision':'approved',grade=st==='revision'?0:Number(data.grade),reportId=data.report==null?null:Number(data.report),reviewId=data.id==null?null:Number(data.id),reviewText=data.text==null||data.text===''?(st==='revision'?bad('Qayta ishlash sababini yozing.'):''):text(data.text);if(!accepted(id,a.org))bad('Talaba tashkilotga qabul qilinmagan.',403);if(st==='approved'&&(!Number.isInteger(grade)||grade<1||grade>5))bad('Baho noto‘g‘ri.');if(reviewText.length>2000)bad('Taqriz 2000 belgidan oshmasligi kerak.');let old=null;if(reviewId!==null){if(!Number.isInteger(reviewId)||reviewId<1)bad('Taqriz topilmadi.',404);old=db.prepare('SELECT id,report_id FROM reviews WHERE id=? AND org=?').get(reviewId,a.org);if(!old)bad('Taqriz topilmadi yoki ruxsat yo‘q.',404)}if(reportId!==null){if(!Number.isInteger(reportId)||reportId<1||!db.prepare('SELECT id FROM reports WHERE id=? AND student=? AND org=?').get(reportId,id,a.org))bad('Hisobot topilmadi yoki ushbu tashkilotga tegishli emas.');if(!old)old=db.prepare('SELECT id,report_id FROM reviews WHERE report_id=? AND org=?').get(reportId,a.org)}if(st==='revision'&&reportId===null&&!old?.report_id)bad('Faqat kunlik hisobotni qayta ishlashga qaytarish mumkin.');if(old)db.prepare('UPDATE reviews SET grade=?,text=?,status=? WHERE id=?').run(grade,reviewText,st,old.id);else db.prepare('INSERT INTO reviews(student,org,grade,text,report_id,status) VALUES (?,?,?,?,?,?)').run(id,a.org,grade,reviewText,reportId,st)}
else if(url.pathname==='/api/report'){requireRole(a,'report');let org=validOrg(data.org);if(!accepted(a.id,org))bad('Tashkilot sizni qabul qilmagan.',403);let file=String(data.file||''),filename=String(data.filename||'');if(filename.length>200||file.length>1400000||(file&&!/^data:[\w.+/-]+;base64,[A-Za-z0-9+/=]+$/.test(file)))bad('Fayl noto‘g‘ri yoki juda katta.');const day=date(data.date),p=periodOf(a.id);if(day>tashkentToday())bad('Kelajakdagi sana uchun hisobot yuborish mumkin emas.');if(p.start&&day<p.start)bad(`Amaliyot ${p.start.split('-').reverse().join('.')} dan boshlanadi.`);if(p.end&&day>p.end)bad('Amaliyot muddati tugagan. Endi amaliyot daftarchangizni yuklab olishingiz mumkin.');let taskId=null;if(data.taskId!=null&&data.taskId!==''){taskId=Number(data.taskId);if(!Number.isInteger(taskId)||taskId<1||!db.prepare('SELECT id FROM tasks WHERE id=? AND student=? AND org=?').get(taskId,a.id,org))bad('Tanlangan vazifa topilmadi.')}if(data.reportId!=null&&data.reportId!==''){const rid=Number(data.reportId);if(!Number.isInteger(rid)||rid<1)bad('Hisobot topilmadi.',404);const oldRep=db.prepare('SELECT * FROM reports WHERE id=? AND student=?').get(rid,a.id);if(!oldRep)bad('Hisobot topilmadi.',404);if(oldRep.org!==org)bad('Hisobot tashkiloti mos emas.');const rev=db.prepare('SELECT id,status FROM reviews WHERE report_id=?').get(rid);if(!rev||rev.status!=='revision')bad('Faqat qayta ishlashga qaytarilgan hisobotni tahrirlab qayta yuborish mumkin.');const repText=text(data.text,5000);let nextFilename=filename,nextFile=file?storeReportFile(file):'',oldToDelete=null;if(!file&&data.keepFile){nextFilename=oldRep.filename;nextFile=oldRep.file}else if(oldRep.file)oldToDelete=oldRep;tx(()=>{db.prepare('UPDATE reports SET date=?,text=?,filename=?,file=?,task_id=? WHERE id=?').run(day,repText,nextFilename,nextFile,taskId,rid);db.prepare('DELETE FROM reviews WHERE id=?').run(rev.id)});if(oldToDelete)deleteReportFiles([oldToDelete])}else{const storedFile=file?storeReportFile(file):'';db.prepare('INSERT INTO reports(student,org,date,text,filename,file,task_id) VALUES (?,?,?,?,?,?,?)').run(a.id,org,day,text(data.text,5000),filename,storedFile,taskId)}}
else bad('So‘rov topilmadi.',404);broadcast();return output(res,200,{state:snapshot(a),version:stateVersion})
}catch(e){return output(res,e.status||400,{error:e.status?e.message:'So‘rovni bajarib bo‘lmadi. Ma’lumotlarni tekshiring.'})}}).listen(PORT,HOST,()=>console.log(`TIFT platformasi ishga tushdi: http://localhost:${PORT}`));
