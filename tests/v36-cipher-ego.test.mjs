import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCipherArchive, caesarShift, decodeCipherText, encodeCipherText, mapMusicCipher } from '../src/lib/cipherVault.mjs';
import { buildEgoBuckets, unpackEgoSlice } from '../src/lib/egoGraph.mjs';

const sample = {
  "id": "observation-test",
  "title": {
    "zh": "三重观测信号（虚构示范）",
    "ja": "三重観測信号（架空の例）",
    "en": "Three observation signals (fictional exercise)"
  },
  "era": {
    "zh": "练习档案",
    "ja": "練習記録",
    "en": "Practice archive"
  },
  "status": "resolved",
  "relatedEntities": [],
  "stages": [
    {
      "clue": {
        "zh": "接收到信号 NDIX。",
        "ja": "信号 NDIX を受信した。",
        "en": "The receiver logged NDIX."
      },
      "hint": {
        "zh": "把每个字母往前移三位。",
        "ja": "各文字を3つ前に戻す。",
        "en": "Move each letter three places back."
      },
      "toolType": "caesar",
      "toolConfig": {
        "text": "NDIX"
      },
      "deductionSteps": [
        {
          "zh": "N 变为 K，按同样规则处理其余字母。",
          "ja": "N は K になる。他の文字にも同じ規則を使う。",
          "en": "N becomes K. Apply the same rule to the other letters."
        }
      ],
      "passphrase": "KAFU",
      "unlockedLore": {
        "zh": "接收器确认这是第一道测试信号。",
        "ja": "受信機が最初のテスト信号を確認した。",
        "en": "The receiver confirms the first test signal."
      }
    },
    {
      "clue": {
        "zh": "纸条上只有 53544152。",
        "ja": "メモには 53544152 とだけ書かれていた。",
        "en": "The note reads 53544152."
      },
      "hint": {
        "zh": "每两位十六进制数字代表一个字节。",
        "ja": "16進数の2桁が1バイトを表す。",
        "en": "Each pair of hexadecimal digits is one byte."
      },
      "toolType": "encoding",
      "toolConfig": {
        "text": "53544152"
      },
      "deductionSteps": [
        {
          "zh": "0x53 对应 S，继续解码余下字节。",
          "ja": "0x53 は S。残りのバイトも変換する。",
          "en": "0x53 is S. Decode the remaining bytes."
        }
      ],
      "passphrase": "STAR",
      "unlockedLore": {
        "zh": "星标指向练习观测站。",
        "ja": "星印は練習用の観測所を指している。",
        "en": "The star marks the training observatory."
      }
    },
    {
      "clue": {
        "zh": "节拍计显示 120，调性主音为 C。",
        "ja": "テンポは120で、主音はC。",
        "en": "The tempo is 120 and the tonic is C."
      },
      "hint": {
        "zh": "用 A=1，依此递增。",
        "ja": "A=1 として順に数える。",
        "en": "Count letters starting with A=1."
      },
      "toolType": "music",
      "toolConfig": {
        "bpm": 120,
        "tonic": "C"
      },
      "deductionSteps": [
        {
          "zh": "120 + 3 = 123，循环数 26 个字母，得到第 19 个。",
          "ja": "120 + 3 = 123。26文字で循環させると19番目になる。",
          "en": "120 + 3 = 123. Wrap around the 26-letter alphabet to position 19."
        }
      ],
      "passphrase": "S",
      "unlockedLore": {
        "zh": "观测站发送了最后两张图层。",
        "ja": "観測所から最後の2枚の画像が送られた。",
        "en": "The observatory sends the final two layers."
      }
    },
    {
      "clue": {
        "zh": "最后收到两张黑白图。",
        "ja": "最後に2枚のモノクロ画像を受信した。",
        "en": "Two monochrome images arrive."
      },
      "hint": {
        "zh": "试试差值，观察不同的像素。",
        "ja": "差の絶対値で異なる画素を見る。",
        "en": "Use Difference to reveal pixels that changed."
      },
      "toolType": "layers",
      "toolConfig": {
        "layers": [
          [
            "01010",
            "01010",
            "10101",
            "01010",
            "01010"
          ],
          [
            "10101",
            "01110",
            "10001",
            "01110",
            "01110"
          ]
        ]
      },
      "deductionSteps": [
        {
          "zh": "相同像素变黑，变化的像素组成字母 T。",
          "ja": "同じ画素は黒くなり、異なる画素で T が現れる。",
          "en": "Identical pixels become black. The differing pixels spell T."
        }
      ],
      "passphrase": "T",
      "unlockedLore": {
        "zh": "模拟观测完成。",
        "ja": "観測演習が完了した。",
        "en": "The observation exercise is complete."
      }
    }
  ]
};

test('Cipher demonstration validates and transformations preserve case and UTF-8',()=>{
  assert.equal(validateCipherArchive(sample).stages.length,4);
  assert.throws(()=>validateCipherArchive({...sample,stages:[]}));
  assert.equal(caesarShift('Ab-Z!',-1),'Za-Y!');
  assert.equal(decodeCipherText('e6 a4 bf','hex'),'椿');
  assert.equal(decodeCipherText('5qS/','base64'),'椿');
  assert.equal(encodeCipherText('椿','hex'),'e6a4bf');
  assert.equal(encodeCipherText('椿','base64'),'5qS/');
  assert.equal(decodeCipherText(encodeCipherText('青い星 🌟','base64'),'base64'),'青い星 🌟');
  assert.throws(()=>decodeCipherText('ff','hex'));
  assert.equal(mapMusicCipher(120,'C').letter,'S');
});

test('Cipher layers accept static same-origin images alongside matrices',()=>{
  const original = sample.stages.find(stage=>stage.toolType==='layers');
  const withLayer = layer=>({...sample,stages:[{...original,toolConfig:{layers:[['01','10'],layer]}}]});
  assert.equal(validateCipherArchive(withLayer('/images/layer.webp')).stages.length,1);
  for (const path of ['https://example.org/layer.png','//example.org/layer.png','/images/../layer.svg','/images/%2e%2e/layer.svg','/images/%252e%252e/layer.svg','/images/layer.png?x=1','/images/file.exe']) {
    assert.throws(()=>validateCipherArchive(withLayer(path)));
  }
});

test('Ego graph slices cap neighbors and response bytes while retaining a two-hop bridge',()=>{
  const ids = ['root','a','b','bridge',...Array.from({length:20},(_,i)=>'song-'+i)];
  const entries = ids.map(id=>({data:{id,title:id,entityType:'work-track'},url:'/zh/'+id+'/'}));
  const edge = (target,type='member-of')=>({target,type});
  const neighbors = new Map([
    ['root',[edge('a'),edge('b'),...ids.slice(4).map(id=>edge(id,'performed-track'))]],
    ['a',[edge('bridge')]],['b',[edge('bridge')]],
  ]);
  const {paths,buckets} = buildEgoBuckets(entries,neighbors,1800);
  assert.ok(buckets.every(bucket=>Buffer.byteLength(bucket.json)<=1800));
  const root = unpackEgoSlice(JSON.parse(buckets.find(bucket=>'songs/'+bucket.bucket+'.json'===paths.get('root')).json),'root');
  assert.equal(root.nodes.length,9);
  assert.equal(root.edges.filter(edge=>edge[1]==='bridge').length,2);
  assert.equal(root.edges.filter(edge=>edge[0]==='root').length,7);
});
