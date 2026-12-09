// Referenztreiber für den Abgleich mit behave (0.9.5 B). Nicht Teil der App.
// behave: github.com/firelab/behave (gemeinfrei). Bauen (Pfad zu behave/src/behave anpassen):
//   g++ -O1 -std=c++14 -I$B driver.cpp $(ls $B/*.cpp | grep -v client.cpp) -o driver -lpthread
// Fixture erzeugen: node tools/behave-referenz/fixture.mjs ./driver tests/fixtures/behave-rothermel.json <commit>
// Treiber: liest Zeilen "fm d1 d10 d100 lh lw windFtMin tanSlope windLimit" (Anteile), schreibt JSON-Zeilen.
#include <cstdio>
#include <iostream>
#include "behaveRun.h"
#include "fuelModels.h"
#include "species_master_table.h"
int main(){
  FuelModels fm; SpeciesMasterTable sp; BehaveRun r(fm, sp);
  int f; double d1,d10,d100,lh,lw,u,t; int lim;
  while (std::cin>>f>>d1>>d10>>d100>>lh>>lw>>u>>t>>lim){
    r.surface.updateSurfaceInputs(f,d1,d10,d100,lh,lw,FractionUnits::Fraction,u,SpeedUnits::FeetPerMinute,
      WindHeightInputMode::DirectMidflame,0,WindAndSpreadOrientationMode::RelativeToUpslope,t*100,SlopeUnits::Percent,0,
      0,FractionUnits::Fraction,0,LengthUnits::Feet,0,FractionUnits::Fraction);
    r.surface.setIsWindLimitEnabled(lim!=0);
    r.surface.doSurfaceRunInDirectionOfMaxSpread();
    printf("{\"fm\":%d,\"M\":[%g,%g,%g,%g,%g],\"u\":%g,\"tan\":%g,\"lim\":%d,\"R\":%.10g,\"IR\":%.10g,\"hs\":%.10g,\"sigma\":%.10g,\"beta\":%.10g,\"ratio\":%.10g,\"mxLive\":%.10g,\"limEx\":%d}\n",
      f,d1,d10,d100,lh,lw,u,t,lim,
      r.surface.getSpreadRate(SpeedUnits::FeetPerMinute),
      r.surface.getReactionIntensity(HeatSourceAndReactionIntensityUnits::BtusPerSquareFootPerMinute),
      r.surface.getHeatSink(HeatSinkUnits::BtusPerCubicFoot),
      r.surface.getCharacteristicSAVR(SurfaceAreaToVolumeUnits::SquareFeetOverCubicFeet),
      r.surface.getPackingRatio(), r.surface.getRelativePackingRatio(),
      r.surface.getLiveFuelMoistureOfExtinction(FractionUnits::Fraction),
      (int)r.surface.getIsWindLimitExceeded());
  }
}
