#!/usr/bin/env python3
"""Verify all four exact Pulse Stack model cases against the independent oracle."""
import hashlib, json, math, pathlib, subprocess, sys

PIN="a110334b715e5d138a4384503b96a906481daeb55f734105d73fb45c246641a0"
def sha(v): return hashlib.sha256(v).hexdigest()
NODE=r"""const fs=require('fs'),vm=require('vm');const h=fs.readFileSync(process.argv[1],'utf8'),m=h.match(/<script[^>]*>([\s\S]*?)<\/script>/);if(!m)throw Error('missing script');const c=vm.createContext({});vm.runInContext(m[1]+'\nthis.output=[simulate(1,false),simulate(6,false),simulate(1,true),simulate(6,true)];',c);console.log(JSON.stringify(c.output));"""
def models(path):
    raw=path.read_bytes()
    assert len(raw)==17263 and sha(raw)==PIN, "selected source differs"
    cases=json.loads(subprocess.check_output(["node","-e",NODE,str(path)],text=True))
    peaks=[1.0512,.5431153378564799,.8762,.51370308785648]
    for k,c in enumerate(cases):
        gap=1 if k%2==0 else 6; inhibited=k>=2; pulses=[2,2+gap,2+2*gap]
        assert c["pulses"]==pulses and len(c["rows"])==18
        prior=0; remaining=0; peak=0; spikes=0
        for i,r in enumerate(c["rows"]):
            exc=.48 if i in pulses else 0; inh=.25 if inhibited and i==pulses[1] else 0
            hold=remaining>0
            before=0 if hold else .7*prior+exc-inh
            spike=not hold and before>=1
            after=0 if hold or spike else before
            remaining=remaining-1 if hold else 2 if spike else 0
            for actual,expected in [(r["excitation"],exc),(r["inhibition"],inh),(r["before"],before),(r["after"],after)]:
                assert math.isclose(actual,expected,abs_tol=1e-12)
            assert r["tick"]==i and r["hold"]==hold and r["spike"]==spike and r["remaining"]==remaining
            prior=after; peak=max(peak,before); spikes+=int(spike)
        assert math.isclose(c["peak"],peaks[k],abs_tol=1e-12) and c["spikes"]==int(k==0)
        assert math.isclose(peak,peaks[k],abs_tol=1e-12) and spikes==int(k==0)
    assert [r["tick"] for r in cases[0]["rows"] if r["spike"]]==[4]
    assert [r["tick"] for r in cases[0]["rows"] if r["hold"]]==[5,6]
    return cases


if __name__ == '__main__':
    if len(sys.argv)>2:
        raise SystemExit('usage: python verify.py [index.html]')
    cases=models(pathlib.Path(sys.argv[1] if len(sys.argv)==2 else 'index.html'))
    print('PASS: 4 model cases, 72 rows; spike/reset tick 4 and hold ticks 5–6.')
    for label,c in zip(['Close','Spaced','Close + inhibition','Spaced + inhibition'],cases):
        print(f"{label}: peak {c['peak']:.12g}; spikes {c['spikes']}")
