// Referenztreiber Wind quer zum Hang und Ellipse (0.9.6 B). Nicht Teil der App. Bauen wie driver.cpp.
// Fixture erzeugen: node tools/behave-referenz/fixture-vektor.mjs ./driver-vektor tests/fixtures/behave-vektor.json <commit>
// Liest Zeilen "fm d1 d10 d100 lh lw windFtMin tanSlope windLimit windDir richtung". windDir: Richtung, in die
// der Wind weht, richtung: Richtung der gesuchten Rate; beide in Grad im Uhrzeigersinn von hangaufwärts.
#include <cstdio>
#include <iostream>
#include "behaveRun.h"
#include "fuelModels.h"
#include "species_master_table.h"
int main(){
  FuelModels fm; SpeciesMasterTable sp; BehaveRun r(fm, sp);
  int f; double d1,d10,d100,lh,lw,u,t,wd,psi; int lim;
  while (std::cin>>f>>d1>>d10>>d100>>lh>>lw>>u>>t>>lim>>wd>>psi){
    r.surface.updateSurfaceInputs(f,d1,d10,d100,lh,lw,FractionUnits::Fraction,u,SpeedUnits::FeetPerMinute,
      WindHeightInputMode::DirectMidflame,wd,WindAndSpreadOrientationMode::RelativeToUpslope,t*100,SlopeUnits::Percent,0,
      0,FractionUnits::Fraction,0,LengthUnits::Feet,0,FractionUnits::Fraction);
    r.surface.setIsWindLimitEnabled(lim!=0);
    r.surface.doSurfaceRunInDirectionOfMaxSpread();
    double R=r.surface.getSpreadRate(SpeedUnits::FeetPerMinute), dir=r.surface.getDirectionOfMaxSpread();
    double lwr=r.surface.getFireLengthToWidthRatio();
    r.surface.doSurfaceRunInDirectionOfInterest(psi, SurfaceFireSpreadDirectionMode::FromIgnitionPoint);
    printf("[%d,%g,%g,%g,%g,%g,%g,%g,%d,%g,%g,%.7g,%.6g,%.7g,%.7g]\n",f,d1,d10,d100,lh,lw,u,t,lim,wd,psi,
      R,dir,lwr,r.surface.getSpreadRateInDirectionOfInterest(SpeedUnits::FeetPerMinute));
  }
}
