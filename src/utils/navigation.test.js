import {MainNavigation} from 'utils/navigation';

const openOn = route => {
  const navigate = jest.fn();
  MainNavigation.setNavigationObject({
    navigate,
    getCurrentRoute: () => ({name: route}),
  });
  MainNavigation.navigate({name: 'TransactionDetails'});
  return navigate;
};

it('opens no page of the wallet over the sign-in page', () => {
  expect(openOn('Login')).not.toHaveBeenCalled();
  expect(openOn('Home')).toHaveBeenCalledWith({name: 'TransactionDetails'});
});
