/**
 * @fileoverview MCP tool descriptions.
 * Provides descriptions and documentation strings for MCP tools exposed to AI agents.
 * Includes detailed explanations of query operators and usage examples.
 */

export const SCREENER_DESCRIPTION = `Screen stocks using Yahoo Finance with powerful query operators. Supports complex nested queries combining multiple criteria. Only use VERIFIED WORKING fields listed below.

**OPERATORS:**
- EQ: Equals (for categorical fields like sector)
- GT/GTE: Greater than / Greater than or equal
- LT/LTE: Less than / Less than or equal
- BTWN: Between two values [field, min, max]
- IS-IN: Match any of multiple values [field, val1, val2, ...]
- AND/OR: Combine multiple conditions

**AVAILABLE FIELDS BY CATEGORY:**

Price & Market Cap: intradaymarketcap, intradayprice, intradaypricechange, percentchange, eodprice, fiftytwowkpercentchange, lastclose52weekhigh.lasttwelvemonths, lastclose52weeklow.lasttwelvemonths

Valuation: peratio.lasttwelvemonths, pegratio_5y, pricebookratio.quarterly, trailingPE, epsTrailingTwelveMonths, bookvalueshare.lasttwelvemonths, lastclosepriceearnings.lasttwelvemonths, lastclosepricebookvalue.lasttwelvemonths

Profitability: returnonequity.lasttwelvemonths, returnonassets.lasttwelvemonths, returnontotalcapital.lasttwelvemonths, dividendyield, dividendpershare.lasttwelvemonths, forward_dividend_yield

Growth: totalrevenues1yrgrowth.lasttwelvemonths, dilutedeps1yrgrowth.lasttwelvemonths, ebitda1yrgrowth.lasttwelvemonths, netincome1yrgrowth.lasttwelvemonths, quarterlyrevenuegrowth.quarterly, leveredfreecashflow1yrgrowth.lasttwelvemonths

Margins: grossprofitmargin.lasttwelvemonths, ebitdamargin.lasttwelvemonths, netincomemargin.lasttwelvemonths

Financials: totalrevenues.lasttwelvemonths, netincomeis.lasttwelvemonths, ebitda.lasttwelvemonths, grossprofit.lasttwelvemonths, operatingincome.lasttwelvemonths, totalassets.lasttwelvemonths, totaldebt.lasttwelvemonths, cashandequivalents.lasttwelvemonths, leveredfreecashflow.lasttwelvemonths

Leverage & Liquidity: currentratio.lasttwelvemonths, quickratio.lasttwelvemonths, totaldebtequity.lasttwelvemonths, ltdebtequity.lasttwelvemonths, altmanzscoreusingtheaveragestockinformationforaperiod.lasttwelvemonths

Trading & Volume: avgdailyvol3m, beta, dayvolume, eodvolume, pctheldinsider, pctheldinst, averageDailyVolume10Day, regularMarketVolume

Short Interest: short_percentage_of_float.value, short_percentage_of_shares_outstanding.value, days_to_cover_short.value, short_interest.value

Technical: relative_strength_index_14day, relative_volume_1day, fiftyDayAverage, fiftyDayAverageChangePercent, twoHundredDayAverage, twoHundredDayAverageChangePercent

ESG: esg_score, highest_controversy (1-5)

Categorical (use EQ/IS-IN): sector, exchange
- Sectors: Technology, Healthcare, Financial Services, Consumer Cyclical, Consumer Defensive, Industrials, Energy, Utilities, Real Estate, Basic Materials, Communication Services
- Exchanges: NMS (NASDAQ), NYQ (NYSE)

**EXAMPLE QUERIES:**

1. Large Cap Value: {"operator":"AND","operands":[{"operator":"GT","operands":["intradaymarketcap",50000000000]},{"operator":"LT","operands":["peratio.lasttwelvemonths",20]}]}

2. Growth at Reasonable Price (GARP): {"operator":"AND","operands":[{"operator":"GT","operands":["totalrevenues1yrgrowth.lasttwelvemonths",15]},{"operator":"LT","operands":["pegratio_5y",2]}]}

3. High Dividend + Quality: {"operator":"AND","operands":[{"operator":"GT","operands":["dividendyield",3]},{"operator":"GT","operands":["returnonequity.lasttwelvemonths",15]}]}`;

export const ETF_SCREENER_DESCRIPTION = `Screen ETFs using Yahoo Finance with powerful query operators. Supports complex nested queries.

**OPERATORS:**
- EQ: Equals (for categorical fields)
- GT/GTE: Greater than / Greater than or equal
- LT/LTE: Less than / Less than or equal
- BTWN: Between two values [field, min, max]
- IS-IN: Match any of multiple values [field, val1, val2, ...]
- AND/OR: Combine multiple conditions

**ETF-SPECIFIC FIELDS:**

Fund Size: fundnetassets (total AUM), netassets

Performance: ytdreturn (YTD return %), trailingthreemonthreturns (3-month return %), trailingThreeMonthNavReturns

Yield: trailingannualdividendyield (annual dividend yield %)

Price: intradayprice, intradaypricechange, percentchange, fiftytwowkpercentchange

Trading: avgdailyvol3m (3-month avg daily volume), beta, dayvolume, averageDailyVolume10Day

Technical: fiftyDayAverage, fiftyDayAverageChangePercent, twoHundredDayAverage, twoHundredDayAverageChangePercent

**EXAMPLE QUERIES:**

1. Large ETFs (AUM > $10B): {"operator":"GT","operands":["fundnetassets",10000000000]}

2. High-Yield ETFs: {"operator":"GT","operands":["trailingannualdividendyield",3]}

3. Momentum ETFs (YTD > 10%): {"operator":"GT","operands":["ytdreturn",10]}`;
