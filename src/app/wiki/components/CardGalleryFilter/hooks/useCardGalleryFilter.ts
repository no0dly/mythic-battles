import { useMemo, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import debounce from "debounce";
import {
  useSearchName,
  useSelectedTypes,
  useSelectedCosts,
  useSelectedMapTypes,
  useSelectedOrigins,
  useFilterActions,
  DEFAULT_FILTER,
} from "@/stores/cardFilters";
import { CARD_TYPES, MAP_TYPE, UNIT_TYPES, HELPER_TYPES } from "@/types/constants";
import { MAPS_FILTER_VALUE, getOriginLabel } from "@/app/wiki/components/CardGallery/utils";
import type { MultiSelectGroup } from "@/components/ui/multi-select";
import type { CardOrigin } from "@/types/database.types";

const ALL_FILTER_OPTIONS_COUNT = Object.values(CARD_TYPES).length + 1; // +1 for maps
const ALL_MAP_TYPE_COUNT = Object.values(MAP_TYPE).length;

export function useCardGalleryFilter(uniqueCosts: number[], uniqueOrigins: CardOrigin[]) {
  const { t } = useTranslation();
  const searchName = useSearchName();
  const selectedTypes = useSelectedTypes();
  const selectedCosts = useSelectedCosts();
  const selectedMapTypes = useSelectedMapTypes();
  const selectedOrigins = useSelectedOrigins();
  const [searchInputValue, setSearchInputValue] = useState(searchName);
  const [prevSearchName, setPrevSearchName] = useState(searchName);

  // Keep the controlled input in sync when Clear (or other store writes) change searchName.
  if (searchName !== prevSearchName) {
    setPrevSearchName(searchName);
    setSearchInputValue(searchName);
  }

  const {
    setSearchName,
    setSelectedTypes,
    setSelectedCosts,
    setSelectedMapTypes,
    setSelectedOrigins,
    clearFilters: clearFilterStore,
  } = useFilterActions();

  const mapsSelected = selectedTypes.includes(MAPS_FILTER_VALUE);

  const hasActiveFilters =
    !!searchName ||
    !selectedTypes.includes(DEFAULT_FILTER) ||
    !selectedCosts.includes(DEFAULT_FILTER) ||
    !selectedMapTypes.includes(DEFAULT_FILTER) ||
    !selectedOrigins.includes(DEFAULT_FILTER);

  const debouncedSetSearchName = useMemo(
    () =>
      debounce((value: string) => {
        setSearchName(value);
      }, 400),
    [setSearchName],
  );

  const onInputChangeHandler = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchInputValue(value);
    debouncedSetSearchName(value);
  };

  const typeOptions: MultiSelectGroup[] = useMemo(
    () => [
      {
        heading: t("units"),
        options: UNIT_TYPES.map((type) => ({ value: type, label: t(`cardType.${type}`) })),
      },
      {
        heading: t("helpers"),
        options: HELPER_TYPES.map((type) => ({ value: type, label: t(`cardType.${type}`) })),
      },
      {
        heading: t("layout"),
        options: [{ value: MAPS_FILTER_VALUE, label: t("maps") }],
      },
    ],
    [t],
  );

  const costOptions = useMemo(
    () => uniqueCosts.map((cost) => ({ value: String(cost), label: String(cost) })),
    [uniqueCosts],
  );

  const mapTypeOptions = useMemo(
    () => Object.values(MAP_TYPE).map((type) => ({ value: type, label: t(`mapTypeTitles.${type}`) })),
    [t],
  );

  const originOptions = useMemo(
    () => uniqueOrigins.map((origin) => ({ value: origin, label: getOriginLabel(origin) })),
    [uniqueOrigins],
  );

  const multiSelectTypeValue = selectedTypes.includes(DEFAULT_FILTER) ? [] : selectedTypes;
  const multiSelectCostValue = selectedCosts.includes(DEFAULT_FILTER) ? [] : selectedCosts;
  const multiSelectMapTypeValue = selectedMapTypes.includes(DEFAULT_FILTER) ? [] : selectedMapTypes;
  const multiSelectOriginValue = selectedOrigins.includes(DEFAULT_FILTER) ? [] : selectedOrigins;

  const handleTypeChange = (values: string[]) => {
    const hasMaps = values.includes(MAPS_FILTER_VALUE);
    const prevHadMaps = selectedTypes.includes(MAPS_FILTER_VALUE);

    if (hasMaps && !prevHadMaps) {
      setSelectedCosts([DEFAULT_FILTER]);
    } else if (!hasMaps && prevHadMaps) {
      setSelectedMapTypes([DEFAULT_FILTER]);
      setSelectedTypes([DEFAULT_FILTER]);
      return;
    }

    if (values.length === 0 || values.length === ALL_FILTER_OPTIONS_COUNT) {
      setSelectedTypes([DEFAULT_FILTER]);
    } else {
      setSelectedTypes(values);
    }
  };

  const handleCostChange = (values: string[]) => {
    if (values.length === 0 || values.length === uniqueCosts.length) {
      setSelectedCosts([DEFAULT_FILTER]);
    } else {
      setSelectedCosts(values);
    }
  };

  const handleMapTypeChange = (values: string[]) => {
    if (values.length === 0 || values.length === ALL_MAP_TYPE_COUNT) {
      setSelectedMapTypes([DEFAULT_FILTER]);
    } else {
      setSelectedMapTypes(values);
    }
  };

  const handleOriginChange = (values: string[]) => {
    if (values.length === 0 || values.length === uniqueOrigins.length) {
      setSelectedOrigins([DEFAULT_FILTER]);
    } else {
      setSelectedOrigins(values);
    }
  };

  const clearFilters = () => {
    debouncedSetSearchName.clear();
    setSearchInputValue("");
    setPrevSearchName("");
    clearFilterStore();
  };

  return {
    mapsSelected,
    hasActiveFilters,
    searchInputValue,
    onInputChangeHandler,
    typeOptions,
    costOptions,
    mapTypeOptions,
    originOptions,
    multiSelectTypeValue,
    multiSelectCostValue,
    multiSelectMapTypeValue,
    multiSelectOriginValue,
    handleTypeChange,
    handleCostChange,
    handleMapTypeChange,
    handleOriginChange,
    clearFilters,
  };
}
