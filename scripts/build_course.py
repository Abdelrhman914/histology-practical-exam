"""Build the exam from the five original PDFs. Requires PyMuPDF and Pillow."""
from pathlib import Path
import hashlib
import io
import json
import re
import shutil
import sys
import unicodedata

import pymupdf as fitz
from PIL import Image

root = Path(sys.argv[1] if len(sys.argv) > 1 else '.course-input')
out = Path('public/course')
for directory in ['images', 'thumbs', 'pdfs']:
    (out / directory).mkdir(parents=True, exist_ok=True)
Path('src/course').mkdir(exist_ok=True)
patterns = {'photos': 'practical photos*.pdf', 'questions': 'practical cells*.pdf',
            'reference': 'PRACTICAL HISTO 1.pdf', 'oral-key': 'oral sheet ansewred.pdf',
            'oral-sheet': 'oral_sheet_No_Answers.pdf'}
docs, metadata, items, audit = {}, {}, [], []
for key, pattern in patterns.items():
    path = next(root.glob(pattern))
    docs[key] = fitz.open(path)
    href = f'/course/pdfs/{key}.pdf'
    shutil.copyfile(path, Path('public') / href.lstrip('/'))
    metadata[key] = {'id': hashlib.sha256(path.read_bytes()).hexdigest(), 'name': path.name,
                     'pages': len(docs[key]), 'size': path.stat().st_size, 'href': href,
                     'archive': 'practical data.zip', 'role': key}

# Each rectangle was checked against the upright image of the actual source leaf.
# Coordinates use the contact-sheet convention documented by scan_crop below.
photo_crops = {
  1:(46,98,168,187), 2:(486,58,713,223), 3:(822,2,1120,243),
  4:(79,380,337,503), 5:(462,375,734,510), 6:(893,360,1129,530),
  7:(80,625,304,793), 8:(511,647,709,806), 9:(903,634,1096,776),
  10:(96,923,270,1078), 11:(556,927,650,1074), 12:(921,948,1103,1085),
  13:(123,41,285,259), 14:(472,74,704,213), 15:(891,58,1125,232),
  16:(73,390,333,498), 17:(461,355,737,490), 18:(911,414,1072,517),
  19:(89,648,323,771), 20:(493,680,711,812), 21:(927,653,1081,799),
  22:(107,930,277,1084), 23:(510,918,656,1096), 24:(856,950,1149,1096),
  25:(74,46,331,257), 26:(495,69,723,218), 27:(864,48,1130,241),
  28:(65,331,332,513), 29:(439,328,775,546), 30:(884,331,1122,514),
  31:(87,638,298,796), 32:(478,642,738,808), 33:(856,641,1168,831),
  34:(72,931,319,1094), 35:(444,901,770,1116), 36:(871,900,1139,1094),
  37:(132,62,252,229), 38:(539,65,662,229), 39:(864,55,1143,236),
  40:(49,333,354,525), 41:(486,346,728,522), 42:(881,346,1129,529),
  43:(43,626,333,815), 44:(474,610,746,824), 45:(901,624,1127,828),
  46:(103,923,288,1081), 47:(490,929,722,1080), 48:(898,902,1105,1091),
  49:(122,77,262,246), 50:(490,69,714,218), 51:(858,41,1168,261),
  52:(85,345,316,533), 53:(479,336,725,516), 54:(903,353,1126,514),
  55:(93,644,320,790), 56:(540,634,691,810), 57:(873,628,1146,804),
  58:(65,913,331,1080), 59:(478,918,746,1082), 60:(872,926,1138,1091),
}
labels = '''LM photomicrograph of the nucleus
EM of Heterochromatic nucleus
EM of Euchromatic nucleus
EM of Nuclear membrane
Diagram of the Cell membrane
EM of 2 adjacent Cell Membranes
EM of a Mitochondrion
EM of the rough endoplasmic reticulum (RER)
EM of the smooth endoplasmic reticulum (SER)
LM of Golgi Apparatus (-ve Image)
LM of Golgi Apparatus (Ag)
EM of Golgi apparatus
EM of Lysosomes
EM of Multivesicular body
LM of Simple Squamous Epithelium
LM of Simple Squamous Epithelium in blood vessel
LM of Simple Cubical Epithelium
LM of Simple Columnar non ciliated Epithelium
LM of Simple Columnar Ciliated Epithelium
LM of Pseudostratified columnar ciliated epithelium with goblet cell
LM of Non keratinized stratified squamous epithelium
LM of keratinized stratified squamous epithelium
LM of Transitional epithelium
LM of Unilocular fat cell stained by (Sudan III)
LM of Plasma cell
LM of Macrophage stained by India ink
LM of Loose areolar C.T.
LM of Mucoid C.T.
LM of White adipose C.T.
LM of brown adipose C.T.
LM of White fibrous C.T. Regular Type
LM of White fibrous C.T. Irregular Type
LM of Yellow Elastic C.T. Orcein stain
LM of Reticular CT silver stain
LM of Hyaline cartilage
LM of Hyaline cartilage
LM of Elastic cartilage orcein stain
LM of White fibrocartilage
LM of Osteoblast
LM of Osteoclast
LM of Decalcified compact bone
LM of Haversian system
LM of Ground compact bone
LM of Spongy bone
Blood Film Showing Neutrophil
Blood Film showing 2 Neutrophils
Blood Film Showing Eosinophil
Blood Film showing Basophil
Blood Film Showing Lymphocyte
Blood Film showing Monocyte
LM of Skeletal muscle (L.S.)
LM of Skeletal muscle (T.S.)
LM of Nerve Trunk (H&E)
LM of Nerve trunk (osmic acid)
LM of Spinal Ganglia H&E
LM of Spinal ganglia (silver)
LM of Sympathetic Ganglia
LM of Medium Sized Artery & Vein
LM of Medium sized artery and vein
LM of Aorta'''.splitlines()

def scan_crop(doc, page, rect):
    pdf_page = docs[doc][page - 1]
    img = Image.open(io.BytesIO(docs[doc].extract_image(pdf_page.get_images()[0][0])['image'])).convert('RGB')
    img = img.transpose(Image.Transpose.ROTATE_90)
    preview = img.copy()
    preview.thumbnail((1600, 1600))
    preview.thumbnail((393, 262))
    idx = (page - 1) % 12
    ox, oy = idx % 3 * 405 + (405 - preview.width) // 2, idx // 3 * 285 + 1
    x1,y1,x2,y2 = rect
    box = (round((x1-ox)*img.width/preview.width), round((y1-oy)*img.height/preview.height),
           round((x2-ox)*img.width/preview.width), round((y2-oy)*img.height/preview.height))
    return img.crop(box)

def source_image(page):
    # Match the displayed field rather than extracting a whole, uncropped PowerPoint asset.
    p = docs['reference'][page - 1]
    blocks = [b for b in p.get_image_info(xrefs=True) if b['width'] > 25 and b['height'] > 25]
    block = max(blocks, key=lambda b: fitz.Rect(b['bbox']).get_area())
    rect = fitz.Rect(block['bbox']) & p.rect
    pix = p.get_pixmap(matrix=fitz.Matrix(2.3,2.3), clip=rect, alpha=False)
    return Image.frombytes('RGB',(pix.width,pix.height),pix.samples)

def save_photo(img, id, doc, page, rect=None):
    img.thumbnail((1800,1600), Image.Resampling.LANCZOS)
    img.save(out/'images'/f'{id}.webp','WEBP',quality=94,method=4)
    thumb=img.copy();thumb.thumbnail((240,160),Image.Resampling.LANCZOS)
    thumb.save(out/'thumbs'/f'{id}.webp','WEBP',quality=83)
    audit.append({'image':id,'pdf':metadata[doc]['name'],'sha256':metadata[doc]['id'], 'page':page,
                  'width':img.width,'height':img.height,'crop':rect,
                  'method':'upright original scan crop' if rect else 'matching reference image field'})
    return {'image':f'/course/images/{id}.webp','thumbnail':f'/course/thumbs/{id}.webp',
            'imageSource':metadata[doc]['name'],'imageDocumentId':metadata[doc]['id'],'imagePage':page}

def source(doc, page):
    return {'source':metadata[doc]['name'],'documentId':metadata[doc]['id'],'page':page}

# Use the matching clean course field where the scan is annotated, clipped or washed out.
clean_reference = {3:4, 17:12, 19:13, 20:14, 21:15, 22:16, 23:17, 25:19, 41:31, 50:38}
assert len(labels) == len(docs['photos']) == 60
for page, label in enumerate(labels,1):
    parts=[('',photo_crops[page],label)]
    if page == 1: parts=[('a',photo_crops[1],'Active'),('b',(234,103,330,190),'Inactive')]
    for suffix,rect,answer in parts:
        id=f'identification-{page:02}{suffix}'
        ref=clean_reference.get(page)
        image=save_photo(source_image(ref),id,'reference',ref) if ref else save_photo(scan_crop('photos',page,rect),id,'photos',page,rect)
        items.append({'id':id,'kind':'cells','prompt': 'Identify the nuclear state. Enter the one-word label printed above this photo.' if page==1 else 'Enter the complete identification label as printed on your practical photo sheet.',
            'answer':answer,'explanation':'','plateId':f'identification-{page:02}',**source('photos',page),**image,
            'keyPage':4 if page==3 else page,'keySource':metadata['reference' if page==3 else 'photos']['name']})

question_crops={
  1:(71,44,325,154),2:(490,40,713,191),3:(888,18,1122,178),4:(52,300,347,469),5:(482,303,744,475),
  7:(67,603,342,726),8:(465,603,738,765),9:(859,601,1149,738),10:(53,890,339,1041),11:(474,875,732,1042),12:(874,888,1148,1041),
  14:(495,24,700,192),15:(870,21,1121,182),16:(80,309,313,461),17:(495,312,730,447),18:(888,312,1133,470),
  20:(493,601,721,764),21:(883,619,1139,777),22:(54,885,334,1059),23:(474,893,733,1055),
  25:(75,24,325,185),26:(487,25,741,181),27:(872,14,1165,183),28:(71,316,331,480),29:(465,318,752,480),
  31:(101,620,269,758),32:(529,617,695,741),33:(934,618,1104,737),34:(110,900,281,1019),35:(484,884,714,1052),36:(927,891,1103,1037),
  38:(511,43,703,170),39:(909,12,1129,189),41:(505,317,684,481),42:(861,294,1178,478),44:(471,597,740,749),45:(949,608,1098,773),
}
# All 30 picture-question plates in the reference are already present in the primary sheet.
matched_refs={2:47,3:48,4:49,5:50,7:52,8:53,9:54,10:55,11:56,12:57,14:59,16:60,17:61,18:62,
              21:64,22:65,23:66,25:68,27:69,28:70,31:72,32:73,33:74,34:75,38:77,39:78,41:80,42:81,44:83,45:84}
key_pages={**dict.fromkeys(range(1,6),6),**dict.fromkeys(range(7,13),13),**dict.fromkeys(range(14,19),19),
           **dict.fromkeys(range(20,24),24),**dict.fromkeys(range(25,30),30),**dict.fromkeys(range(31,37),37),
           38:40,39:40,41:43,42:43}
# Multi-arrow and fill-in questions are separated into one field per expected term.
questions={
 1:[('Identify the red arrow.','Phospholipid bilayer'),('Identify the black arrow.','intrinsic protein'),('Identify the yellow arrow.','glycoprotein'),('Identify the blue arrow.','glycolipid')],
 2:[('Identify the structure.','Euchromatic nucleus'),('Identify the blue arrow.','peripheral chromatin'),('Identify the yellow arrow.','nucleolus')],
 3:[('Identify the organelle.','Mitochondria'),('Yellow arrows point to...','cristae'),('Blue arrowhead points to...','mitochondrial double membrane')],
 4:[('Identify the organelle.','RER'),('Identify the red arrow.','ribosomes'),('Mention the main function of this organelle.','protein synthesis')],
 5:[('Identify the organelle.','Golgi Apparatus'),('Identify the green face.','immature face'),('Identify the red face.','mature face')],
 7:[('Identify type of epithelium.','Simple squamous epithelium'),('The arrow point to...','flat nucleus'),('Mention the site of this epith.','blood vessels')],
 8:[('Identify the type of epithelium.','Simple cubical epith'),('The black arrow point to...','round nucleus'),('Mention one site for this type.','renal tubules')],
 9:[('Identify the type of epithelium.','Pseudostratified columnar ciliated epith'),('The black arrow point to...','cilia'),('The yellow arrow point to...','goblet cells'),('Mention one site for this epith.','trachea')],
 10:[('Name the type of epithelium.','Simple columnar non ciliated'),('The arrow point to...','basement membrane'),('Mention one site of it.','small intestine')],
 11:[('Name type of epithelium.','Transitional epith'),('Mention one site for it.','Urinary bladder'),('The arrow 1 point to...','dome cell'),('The arrow 2 point to...','basement membrane')],
 12:[('This type of epithelium is called...','Non keratinized stratified squamous epith'),('Mention one sites for this type.','oral cavity'),('Red arrow points to...','connective tissue')],
 14:[('Identify type of tissue.','Loose areolar C.T.'),('Identify blue arrow.','collagen fibers'),('Identify yellow arrow.','Elastic fibers'),('Mention one function.','Defensive function')],
 15:[('Identify the type of tissue.','Brown adipose CT'),('The arrow points to...','multilocular fat cell'),('Mention one function.','heat production')],
 16:[('Identify the type of tissue.','Reticular C.T.'),('Mention a special stain for it.','Ag'),('List one visible character.','Delicate')],
 17:[('What is the type of tissue (be specific)?','Irregular white fibrous C.T.'),('Name cell is pointed out by black arrow.','Fibroblast'),('Arrowhead point to...','collagen fibers')],
 18:[('What is the type of tissue?','Yellow elastic C.T.'),('The arrow point to...','Elastic fibers'),('Mention special stain.','orcein stain')],
 20:[('Identify the section.','Hyaline cartilage'),('Red arrow points to...','chondrocyte in lacuna'),('Black one points to...','perichondrium')],
 21:[('The red arrow points to the...','Outer fibrous layer'),('The blue arrow points to...','Inner chondrogenic layer'),('The yellow circle surrounds...','cell nest')],
 22:[('Identify the tissue.','Yellow Elastic cartilage'),('Identify number 1.','chondrocyte in lacuna'),('Identify number 2.','elastic fibers'),('Mention the stain.','orcein stain')],
 23:[('Identify the tissue.','White fibrocartilage'),('The green arrow points to...','collagen fibers'),('The yellow circle surrounds...','chondrocyte in lacuna')],
 25:[('Identify the section.','Decalcified compact bone'),('The yellow outline marks the...','Haversian system'),('The red arrow points to the...','Haversian canal'),('The cell pointed by the blue arrow is...','osteocyte')],
 26:[('Identify the tissue.','Decalcified compact bone'),('The yellow arrow point to...','haversian canal'),('The blue arrow point to...','osteocyte'),('The yellow outline constitutes the...','interstitial lamellae')],
 27:[('Identify the section.','Spongy bone'),('Blue arrow point to...','osteoblast'),('Green arrow point to...','osteocyte')],
 28:[('Identify the section.','Ground compact bone'),('Identify arrow 1 (red).','lacuna'),('Identify arrow 2 (yellow).','canaliculi')],
 29:[('Identify the section.','Spongy bone'),('Identify the yellow arrow.','osteoclast'),('Identify the green arrow.','osteoblast')],
 31:[('This is...','Blood film'),('Stained with...','Leishman\u2019s stain'),('The blue arrow points to...','Neutrophil')],
 32:[('This is...','Blood film'),('Stained with...','Leishman\u2019s stain'),('The arrow points to...','Eosinophil')],
 33:[('This is a...','Blood film'),('Stained with...','Leishman\u2019s stain'),('The arrow points to...','Basophil')],
 34:[('The blue arrows point to...','Monocytes'),('The red arrow points to...','lymphocytes')],
 35:[('Blue arrows point to...','basophils'),('Red arrow points to...','neutrophils'),('Black arrowhead points to...','lymphocytes')],
 36:[('Red arrow point to...','Monocytes'),('Blue arrow point to...','Neutrophil')],
 38:[('Identify the tissue.','Skeletal muscle, LS'),('The arrows point to...','peripheral nucleus')],
 39:[('Identify the tissue, be specific.','Skeletal muscle, TS'),('The blue arrow points to...','epimysium'),('The yellow arrow points to...','perimysium')],
 41:[('Wavy arrow points to...','Schwann cell'),('Arrow points to...','axon'),('Arrow head points to...','neurolemmal sheath')],
 42:[('Red arrows point to...','Perineurium'),('Red circle surround the...','nerve bundle'),('Arrowheads point to...','myelin sheath'),('Stained with...','osmic acid')],
 44:[('1. This is a wall of...',''),('2. This is a wall of...','')],
 45:[('This is the wall of... Stained with...',''),('Identify number 1, 2 & 3.','')],
}
assert len(questions)==37 and len(matched_refs)==30
for page, entries in questions.items():
    id=f'photo-question-{page:02}'
    image=save_photo(scan_crop('questions',page,question_crops[page]),id,'questions',page,question_crops[page])
    for i,(prompt,answer) in enumerate(entries,1):
        item={'id':f'{id}-{i}','kind':'questions','prompt':prompt,'answer':answer,'explanation':'',
              'plateId':id,'part':i,'partCount':len(entries),'sourceRole':'primary',**source('questions',page),**image}
        if answer: item.update(keyPage=11 if (page,i)==(11,2) else key_pages[page],keySource=metadata['questions']['name'])
        else: item.update(ungraded=True,explanation='No answer key is printed for this plate in either supplied practical PDF.')
        if page in matched_refs:item['referencePage']=matched_refs[page]
        if page==28 and i>1:item['explanation']='The printed sheet repeats "red arrow". The numbered pointers in its photo distinguish the two answers.'
        items.append(item)

def numbered(doc):
    fields={};section='names';current=None
    for page in docs[doc]:
        for raw in page.get_text().splitlines():
            line=raw.strip()
            if not line or line.isdigit() or line.startswith('Write the scientific term'):continue
            if line.startswith('True or false:'):section='judgement';current=None;continue
            match=re.match(r'^(\d+)\.\s*(.*)',line)
            if match:
                current=(section,int(match[1]));fields[current]=[page.number+1,match[2]]
            elif current:fields[current][1]+=' '+line
    return fields

blank=numbered('oral-sheet');key=numbered('oral-key')
assert len(blank)==len(key)==90
for (kind,n),(page,prompt) in blank.items():
    keypage,full=key[(kind,n)];explanation='';alternatives=[]
    if kind=='judgement':
        match=re.search(r'\((True|False)\b(.*?)\)\s*$',full)
        assert match,full
        answer='Right' if match[1]=='True' else 'Wrong'
        explanation=match[2].strip(' \u2014-.')
    else:
        if n<17:
            q=prompt.rstrip('.')
            assert full.lower().startswith(q.lower()),(n,prompt,full)
            answer=full[len(q):].strip(' .')
        else:
            match=re.search(r'\(([^()]+)\)\.?\s*$',full);assert match,(n,full)
            answer=match[1]
        if ' / ' in answer:alternatives=answer.split(' / ')
        if '(' in answer:
            alternatives.extend([answer.split(' (')[0],answer.split(' (')[-1].rstrip(')')])
    item={'id':f'oral-{kind}-{n:02}','kind':kind,'prompt':unicodedata.normalize('NFKC',prompt),'answer':answer,
          'explanation':explanation,**source('oral-sheet',page),'keySource':metadata['oral-key']['name'],'keyPage':keypage,'printedNumber':n}
    if alternatives:item['acceptedAnswers']=alternatives
    items.append(item)

def write(path,data):Path(path).write_text(json.dumps(data,ensure_ascii=True,indent=2)+'\n')
write('src/course/bank.json',items)
write('src/course/sources.json',list(metadata.values()))
write('public/course/provenance.json',{'archive':'practical data.zip','images':audit,'referenceQuestionMatches':matched_refs})
print('Course-only bank:',{k:sum(i['kind']==k for i in items) for k in ['cells','questions','names','judgement']})
print('Original source leaves: 60 identification plates, 37 question plates, 30 checked reference matches.')
print('Unkeyed prompts retained for review:',sum(i.get('ungraded',False) for i in items))