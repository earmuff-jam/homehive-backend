import dayjs from "dayjs";

export const getLeaseEndDateWithParams = (rentalTerm, rentalStartDate) => {
  const unitOfRentalTerm = rentalTerm?.endsWith("y") ? "year" : "month";

  const leaseEndDate = dayjs(rentalStartDate)
    .add(parseInt(rentalTerm), unitOfRentalTerm)
    .format("MM-DD-YYYY");

  return {
    leaseEndDate: leaseEndDate,
    diffFromToday: leaseEndDate?.diff(dayjs(), "day"),
  };
};
