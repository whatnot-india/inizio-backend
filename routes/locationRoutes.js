import express from "express";
import { Country, State, City } from "country-state-city";

const router = express.Router();

// Get all countries
router.get("/countries", (req, res) => {
  try {
    const countries = Country.getAllCountries().map((country) => ({
      name: country.name,
      isoCode: country.isoCode,
      phonecode: country.phonecode,
      flag: country.flag,
    }));

    res.json(countries);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get states for a country
router.get("/states/:countryCode", (req, res) => {
  try {
    const { countryCode } = req.params;
    const states = State.getStatesOfCountry(countryCode).map((state) => ({
      name: state.name,
      isoCode: state.isoCode,
    }));
    res.json(states);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get cities for a state
router.get("/cities/:countryCode/:stateCode", (req, res) => {
  try {
    const { countryCode, stateCode } = req.params;
    const cities = City.getCitiesOfState(countryCode, stateCode).map((city) => ({
      name: city.name,
    }));
    res.json(cities);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
