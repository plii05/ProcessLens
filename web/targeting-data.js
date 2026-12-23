// Aggregate counts and held-out spend moments. See scripts/prepare-targeting.py.
const TargetingData={
 "source": "https://raw.githubusercontent.com/W-Tran/uplift-modelling/0b9b1787a33a0f67bd66dda6910b08fa67c1564d/data/hillstrom/Kevin_Hillstrom_MineThatData_E-MailAnalytics_DataMiningChallenge_2008.03.20.csv",
 "sha256": "27bab8c5d3669f26ec08ebb50a0a78317542f29501156f2e2af6781fab4cd7e2",
 "groups": {
  "01L": {
   "train": [
    [
     2063,
     5
    ],
    [
     2169,
     23
    ],
    [
     2080,
     22
    ]
   ],
   "test": [
    [
     2139,
     4,
     82749,
     2422408329
    ],
    [
     2101,
     21,
     221775,
     4534894517
    ],
    [
     2162,
     16,
     242952,
     5711307746
    ]
   ]
  },
  "01R": {
   "train": [
    [
     2676,
     17
    ],
    [
     2671,
     35
    ],
    [
     2675,
     29
    ]
   ],
   "test": [
    [
     2641,
     23,
     170391,
     2030462047
    ],
    [
     2627,
     25,
     293040,
     5712929198
    ],
    [
     2730,
     32,
     310674,
     5397986258
    ]
   ]
  },
  "10L": {
   "train": [
    [
     2152,
     7
    ],
    [
     2128,
     20
    ],
    [
     2146,
     11
    ]
   ],
   "test": [
    [
     2129,
     9,
     114924,
     1683268254
    ],
    [
     2069,
     22,
     296407,
     6856403465
    ],
    [
     2108,
     7,
     101977,
     2458857027
    ]
   ]
  },
  "10R": {
   "train": [
    [
     2682,
     18
    ],
    [
     2676,
     36
    ],
    [
     2679,
     21
    ]
   ],
   "test": [
    [
     2675,
     19,
     240291,
     5634474015
    ],
    [
     2685,
     32,
     413441,
     11165865271
    ],
    [
     2689,
     20,
     334817,
     8898499459
    ]
   ]
  },
  "11L": {
   "train": [
    [
     299,
     2
    ],
    [
     342,
     5
    ],
    [
     331,
     3
    ]
   ],
   "test": [
    [
     320,
     2,
     48107,
     1458222985
    ],
    [
     356,
     5,
     74834,
     2211584882
    ],
    [
     321,
     4,
     28734,
     306051908
    ]
   ]
  },
  "11R": {
   "train": [
    [
     754,
     9
    ],
    [
     745,
     22
    ],
    [
     732,
     10
    ]
   ],
   "test": [
    [
     776,
     7,
     84053,
     1614493481
    ],
    [
     738,
     21,
     234997,
     4946706283
    ],
    [
     734,
     14,
     136149,
     3588579897
    ]
   ]
  }
 },
 "split": "SHA-256(ProcessLens-v2.5:<zero-based row>), first half train"
}
if(typeof module!=='undefined')module.exports=TargetingData
