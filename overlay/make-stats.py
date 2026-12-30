# Rebuilds stats.json from Exiled Exchange 2's stat list (MIT licence, see THIRD-PARTY.txt).
# Usage: python3 make-stats.py path/to/exiled-exchange-2/renderer/public/data/en/stats.ndjson
import collections,json,re,sys
KINDS=['explicit','implicit','enchant','fractured','desecrated','crafted']
out=collections.OrderedDict()
for line in open(sys.argv[1],encoding='utf8'):
    row=json.loads(line)
    for stat in row.get('stats',[row]):
        ids={k:v for k,v in ((stat.get('trade') or {}).get('ids') or {}).items() if k in KINDS}
        for m in stat['matchers'] if ids else []:
            old=out.setdefault(m['string'],{'n':1 if m.get('negate') else 0,'v':m.get('value'),'ids':{}})
            for k,v in ids.items():old['ids'][k]=sorted(set(old['ids'].get(k,[]))|{x.split('.',1)[1] for x in v})
rows=[[s,x['n'],x['v'],x['ids']] for s,x in out.items()]
json.dump(rows,open('stats.json','w',encoding='utf8'),ensure_ascii=False,separators=(',',':'))
print(len(rows))
