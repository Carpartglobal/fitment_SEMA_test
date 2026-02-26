# SEMA ACES 4.0 Data

Place your SEMA ACES 4.0 XML exports in this folder. Each brand export typically comes as a subfolder like:

```
SDC_JNWT_ACES 4.0 XML_20260218_21670600/
  └── SDC_JNWT_ACES 4.0 XML_20260218_21670600.xml
SDC_BLDV_ACES 4.0 XML_20260218_21670374/
  └── SDC_BLDV_ACES 4.0 XML_20260218_21670374.xml
...
```

## Your files (current project source)

- `SDC_HGRT_ACES 4.0 XML_20260218_21670299/SDC_HGRT_ACES 4.0 XML_20260218_21670299.xml`
- `SDC_JNWT_ACES 4.0 XML_20260218_21670498/SDC_JNWT_ACES 4.0 XML_20260218_21670498.xml`
- `SDC_BLDV_ACES 4.0 XML_20260218_21670374/SDC_BLDV_ACES 4.0 XML_20260218_21670374.xml`
- `SDC_BGRW_ACES 4.0 XML_20260218_21670156/SDC_BGRW_ACES 4.0 XML_20260218_21670156.xml`
- `SDC_JNWT_ACES 4.0 XML_20260218_21670600/SDC_JNWT_ACES 4.0 XML_20260218_21670600.xml`

## Notes

- These XML files are the source input for `scripts/import-aces.js`.
- If XML files are very large, keep them in the project root `sema-data/` and use this folder as logic/docs package.
