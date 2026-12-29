"""Private, disposable PostgreSQL cluster. Run as a non-root user after npm run build."""
from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import run, Popen
import json
import sys
import os
import secrets
import socket
import time
from urllib.request import urlopen, Request
from urllib.error import HTTPError


def port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return str(sock.getsockname()[1])


with TemporaryDirectory() as folder:
    base = Path(folder)
    pgdata = base / "data"
    admin = base / "password"
    admin.write_text(secrets.token_hex(48))
    admin.chmod(0o400)
    dbport = port()
    apiport = port()
    origin = "http://127.0.0.1:" + apiport
    env = {
        "PATH": os.environ["PATH"],
        "NODE_ENV": "production",
        "TWELVE_DB_HOST": "127.0.0.1",
        "TWELVE_DB_PORT": dbport,
        "TWELVE_DB_PASSWORD": secrets.token_hex(32),
        "APP_ORIGIN": "https://example.invalid",
        "PORT": apiport
    }
    migrate_env = dict(env, TWELVE_ADMIN_FILE=str(admin))

    def node(code, variables=env):
        run(["node", "--experimental-strip-types", "--input-type=module", "-e", code],
            env=variables, check=True)

    def migrate(variables=migrate_env, success=True):
        result = run(["node", "--experimental-strip-types", "server/bootstrap.ts"], env=variables)
        assert (result.returncode == 0) == success

    def pg(command):
        run(["pg_ctl", "-D", str(pgdata), "-l", str(base / "server.log"),
             "-o", "-k '' -h 127.0.0.1 -p " + dbport, "-m", "fast", "-w", command], check=True)

    def check_app():
        app = Popen(["node", "--experimental-strip-types", "server/main.ts"], env=env)
        try:
            for _ in range(80):
                try:
                    assert urlopen(origin+"/health", timeout=2).status == 200
                    break
                except OSError:
                    time.sleep(.15)
            else:
                raise AssertionError("App readiness timeout")
            assert app.poll() is None
            assert b"<title>Twelve</title>" in urlopen(origin).read()
            body = json.dumps({"email":"test@example.invalid","password":secrets.token_hex(16),"name":"Sample"})
            request = Request(origin+"/api/register", data=body.encode(), headers={
                "content-type":"application/json", "x-twelve":"1"})
            try:
                urlopen(request)
                raise AssertionError("Registration should default to closed")
            except HTTPError as e:
                assert e.code == 403
        finally:
            app.terminate()
            app.wait(timeout=10)

    run(["initdb", "-D", str(pgdata), "-U", "postgres", "--auth=scram-sha-256",
         "--pwfile="+str(admin), "-E", "UTF8", "--locale=C"], check=True)
    pg("start")
    try:
        node("""
        import pg from 'pg'
        import {readFileSync} from 'node:fs'
        const client=new pg.Client({host:'127.0.0.1',port:+process.env.TWELVE_DB_PORT,
          user:'postgres',database:'postgres',password:readFileSync(process.env.TWELVE_ADMIN_FILE,'utf8')})
        await client.connect()
        await client.query('CREATE DATABASE twelve')
        await client.end()
        """, migrate_env)
        if '--upgrade' in sys.argv:
            node('''
            import pg from 'pg'
            import {createHash} from 'node:crypto'
            import {readFileSync} from 'node:fs'
            const client=new pg.Client({host:'127.0.0.1',port:+process.env.TWELVE_DB_PORT,
             user:'postgres',database:'twelve',password:readFileSync(process.env.TWELVE_ADMIN_FILE,'utf8')})
            await client.connect()
            const old=readFileSync('migrations/001_core.sql','utf8')
            await client.query(old)
            await client.query('CREATE TABLE schema_versions(name text PRIMARY KEY,hash text NOT NULL,applied_at timestamptz DEFAULT now())')
            await client.query("INSERT INTO schema_versions(name,hash) VALUES('001_core.sql',$1)",[createHash('sha256').update(old).digest('hex')])
            const {rows:[a]}=await client.query("INSERT INTO accounts(email,display_name,password_hash,revision) VALUES('older@example.invalid','Sample','fixture',7) RETURNING id,space")
            const doc={complete:true,profile:{Interests:'Clay'},share:[],plans:[],responses:{},skipped:[],notes:[{id:'before123',date:'2026-04-01',body:'Existing private note',active:true,idea:false}]}
            await client.query('INSERT INTO journals(owner_id,space,document) VALUES($1,$2,$3)',[a.id,a.space,doc])
            await client.end()
            ''', migrate_env)
        migrate()
        node("""
        import {runtimePool} from './server/runtime.ts'
        import {verifyRole} from './server/db.ts'
        import assert from 'node:assert/strict'
        const pool=runtimePool()
        await verifyRole(pool)
        const {rows:[r]}=await pool.query(`SELECT current_user,rolsuper,rolcreaterole,rolcreatedb,rolbypassrls,
          pg_has_role('twelve_runtime','USAGE') AS inherited FROM pg_roles WHERE rolname=current_user`)
        assert.deepEqual(r,{current_user:'twelve_app',rolsuper:false,rolcreaterole:false,rolcreatedb:false,rolbypassrls:false,inherited:true})
        await assert.rejects(pool.query('CREATE TABLE public.unwanted(id int)'),{code:'42501'})
        await assert.rejects(pool.query('SELECT * FROM schema_versions'),{code:'42501'})
        await pool.query("INSERT INTO accounts(email,display_name,password_hash) VALUES('persist@example.invalid','Fixture','disabled')")
        await pool.end()
        """)
        check_app()
        migrate()
        migrate(dict(migrate_env,TWELVE_DB_PASSWORD=secrets.token_hex(32)),False)
        pg("restart")
        migrate()
        check_app()
        node("""
        import {runtimePool} from './server/runtime.ts'
        import assert from 'node:assert/strict'
        const pool=runtimePool()
        assert.equal((await pool.query("SELECT 1 FROM accounts WHERE email='persist@example.invalid'")).rowCount,1)
        await pool.end()
        """)
        if '--upgrade' in sys.argv:
            node('''
            import {runtimePool} from './server/runtime.ts'
            import {transaction} from './server/db.ts'
            import {loadSpace} from './server/workspace.ts'
            import assert from 'node:assert/strict'
            const pool=runtimePool()
            await transaction(pool,async db=>{
              const {rows:[a]}=await db.query("SELECT id FROM accounts WHERE email='older@example.invalid'")
              await db.query("SELECT set_config('twelve.viewer',$1,true)",[a.id])
              const {scope,revision}=await loadSpace(db,a.id)
              assert.equal(revision,7)
              assert.equal(scope.program.version,1)
              assert.equal(scope.own.notes[0].body,'Existing private note')
            })
            await pool.end()
            ''')
            print('Prior schema upgraded with existing private record, enrollment and revision preserved')
        print("Bootstrap, runtime privileges, closed registration, redeploy, restart and persistence verified")
    finally:
        pg("stop")
